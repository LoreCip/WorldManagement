use super::fs::{
    ensure_world_dirs, now_stamp, open_world_db, save_registry, world_dir, world_paths,
    DEFAULT_PDF_BYTES,
};
use super::models::WorldInfo;
use crate::services::{AppPathsState, DbState, WorldEntry, WorldRegistry, WorldsState};
use crate::utils::ResultExt;
use std::fs;
use std::io;
use std::path::Path;
use tauri::State;
use uuid::Uuid;

fn list_infos(registry: &WorldRegistry) -> Vec<WorldInfo> {
    registry
        .worlds
        .iter()
        .map(|e| WorldInfo::from_entry(e, &registry.active_world_id))
        .collect()
}

#[tauri::command]
pub fn list_worlds(worlds: State<'_, WorldsState>) -> Result<Vec<WorldInfo>, String> {
    let registry = worlds.registry.lock().map_str()?;
    Ok(list_infos(&registry))
}

#[tauri::command]
pub fn get_active_world(worlds: State<'_, WorldsState>) -> Result<WorldInfo, String> {
    let registry = worlds.registry.lock().map_str()?;
    registry
        .worlds
        .iter()
        .find(|e| e.id == registry.active_world_id)
        .map(|e| WorldInfo::from_entry(e, &registry.active_world_id))
        .ok_or_else(|| "Nessun mondo attivo trovato.".to_string())
}

/// Apre il db + risolve i path del mondo `world_id` e li installa come stato
/// attivo dell'app (sostituendo connessione e cartelle correnti).
fn swap_active_world(
    world_id: &str,
    worlds: &State<'_, WorldsState>,
    db_state: &State<'_, DbState>,
    paths_state: &State<'_, AppPathsState>,
) -> Result<(), String> {
    let wdir = world_dir(&worlds.app_dir, world_id);
    let paths = world_paths(&worlds.app_dir, world_id);
    ensure_world_dirs(&paths, DEFAULT_PDF_BYTES).map_str()?;
    let conn = open_world_db(&wdir)?;

    *db_state.0.lock().map_str()? = conn;
    *paths_state.0.lock().map_str()? = paths;

    Ok(())
}

#[tauri::command]
pub fn create_world(
    name: String,
    worlds: State<'_, WorldsState>,
    db_state: State<'_, DbState>,
    paths_state: State<'_, AppPathsState>,
) -> Result<WorldInfo, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Il nome del mondo non può essere vuoto.".to_string());
    }

    add_and_activate(Uuid::new_v4().to_string(), trimmed, &worlds, &db_state, &paths_state)
}

/// Registra il mondo `id` (cartella gia pronta o da creare) e lo rende attivo.
fn add_and_activate(
    id: String,
    name: &str,
    worlds: &State<'_, WorldsState>,
    db_state: &State<'_, DbState>,
    paths_state: &State<'_, AppPathsState>,
) -> Result<WorldInfo, String> {
    swap_active_world(&id, worlds, db_state, paths_state)?;

    let entry = WorldEntry {
        id: id.clone(),
        name: name.to_string(),
        created_at: now_stamp(),
    };
    let info = WorldInfo::from_entry(&entry, &id);
    let mut registry = worlds.registry.lock().map_str()?;
    registry.worlds.push(entry);
    registry.active_world_id = id;
    save_registry(&worlds.app_dir, &registry).map_str()?;
    Ok(info)
}

fn copy_dir(src: &Path, dst: &Path) -> io::Result<()> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let to = dst.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &to)?;
        } else {
            fs::copy(entry.path(), to)?;
        }
    }
    Ok(())
}

/// Copia il mondo attivo in `<dest>/<nome mondo> <stamp>/`: world.db (VACUUM INTO,
/// coerente anche a db aperto), media e template. Restituisce la cartella creata.
#[tauri::command]
pub fn export_world_backup(
    dest: String,
    stamp: String,
    worlds: State<'_, WorldsState>,
    db_state: State<'_, DbState>,
) -> Result<String, String> {
    let (id, name) = {
        let registry = worlds.registry.lock().map_str()?;
        let e = registry
            .worlds
            .iter()
            .find(|e| e.id == registry.active_world_id)
            .ok_or_else(|| "Nessun mondo attivo trovato.".to_string())?;
        (e.id.clone(), e.name.clone())
    };
    let folder: String = format!("{name} {stamp}")
        .chars()
        .map(|c| if c.is_alphanumeric() || " -_".contains(c) { c } else { '_' })
        .collect();
    let target = Path::new(&dest).join(folder.trim());
    if target.exists() {
        return Err(format!("La cartella {} esiste gia.", target.display()));
    }
    fs::create_dir_all(&target).map_str()?;

    let db_copy = target.join("world.db");
    db_state
        .0
        .lock()
        .map_str()?
        .execute("VACUUM INTO ?1", [db_copy.to_string_lossy()])
        .map_str()?;
    let wdir = world_dir(&worlds.app_dir, &id);
    for sub in ["media", "sheetTemplates"] {
        copy_dir(&wdir.join(sub), &target.join(sub)).map_str()?;
    }
    Ok(target.to_string_lossy().into_owned())
}

/// Importa un backup (cartella con world.db) come nuovo mondo e lo rende attivo.
#[tauri::command]
pub fn import_world_backup(
    src: String,
    worlds: State<'_, WorldsState>,
    db_state: State<'_, DbState>,
    paths_state: State<'_, AppPathsState>,
) -> Result<WorldInfo, String> {
    let src = Path::new(&src);
    if !src.join("world.db").is_file() {
        return Err("La cartella scelta non contiene un backup (manca world.db).".to_string());
    }
    let id = Uuid::new_v4().to_string();
    let wdir = world_dir(&worlds.app_dir, &id);
    if let Err(e) = copy_dir(src, &wdir) {
        let _ = fs::remove_dir_all(&wdir);
        return Err(e.to_string());
    }
    let name = src
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Backup".to_string());
    add_and_activate(id, &name, &worlds, &db_state, &paths_state).inspect_err(|_| {
        let _ = fs::remove_dir_all(&wdir);
    })
}

#[tauri::command]
pub fn switch_world(
    id: String,
    worlds: State<'_, WorldsState>,
    db_state: State<'_, DbState>,
    paths_state: State<'_, AppPathsState>,
) -> Result<WorldInfo, String> {
    {
        let registry = worlds.registry.lock().map_str()?;
        if !registry.worlds.iter().any(|e| e.id == id) {
            return Err("Mondo non trovato.".to_string());
        }
    }

    swap_active_world(&id, &worlds, &db_state, &paths_state)?;

    let mut registry = worlds.registry.lock().map_str()?;
    registry.active_world_id = id.clone();
    save_registry(&worlds.app_dir, &registry).map_str()?;

    Ok(WorldInfo::from_entry(
        registry.worlds.iter().find(|e| e.id == id).unwrap(),
        &registry.active_world_id,
    ))
}

#[tauri::command]
pub fn rename_world(
    id: String,
    name: String,
    worlds: State<'_, WorldsState>,
) -> Result<WorldInfo, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Il nome del mondo non può essere vuoto.".to_string());
    }

    let mut registry = worlds.registry.lock().map_str()?;
    let entry = registry
        .worlds
        .iter_mut()
        .find(|e| e.id == id)
        .ok_or_else(|| "Mondo non trovato.".to_string())?;
    entry.name = trimmed.to_string();
    save_registry(&worlds.app_dir, &registry).map_str()?;

    Ok(WorldInfo::from_entry(
        registry.worlds.iter().find(|e| e.id == id).unwrap(),
        &registry.active_world_id,
    ))
}

#[tauri::command]
pub fn delete_world(id: String, worlds: State<'_, WorldsState>) -> Result<Vec<WorldInfo>, String> {
    let mut registry = worlds.registry.lock().map_str()?;

    if registry.worlds.len() <= 1 {
        return Err("Impossibile eliminare l'unico mondo rimanente.".to_string());
    }
    if registry.active_world_id == id {
        return Err("Impossibile eliminare il mondo attualmente attivo.".to_string());
    }
    if !registry.worlds.iter().any(|e| e.id == id) {
        return Err("Mondo non trovato.".to_string());
    }

    registry.worlds.retain(|e| e.id != id);
    save_registry(&worlds.app_dir, &registry).map_str()?;

    let wdir = world_dir(&worlds.app_dir, &id);
    let _ = std::fs::remove_dir_all(wdir);

    Ok(list_infos(&registry))
}

#[cfg(test)]
mod tests {
    use super::copy_dir;
    use rusqlite::Connection;

    #[test]
    fn backup_copies_db_and_nested_folders() {
        let root = std::env::temp_dir().join(format!("wm-backup-{}", uuid::Uuid::new_v4()));
        let src = root.join("src");
        std::fs::create_dir_all(src.join("media/sub")).unwrap();
        std::fs::write(src.join("media/sub/a.png"), b"img").unwrap();

        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE t(x); INSERT INTO t VALUES (42);").unwrap();
        let db_copy = root.join("dst/world.db");
        std::fs::create_dir_all(root.join("dst")).unwrap();
        conn.execute("VACUUM INTO ?1", [db_copy.to_string_lossy()]).unwrap();
        copy_dir(&src.join("media"), &root.join("dst/media")).unwrap();

        let copy = Connection::open(&db_copy).unwrap();
        let x: i64 = copy.query_row("SELECT x FROM t", [], |r| r.get(0)).unwrap();
        assert_eq!(x, 42);
        assert_eq!(std::fs::read(root.join("dst/media/sub/a.png")).unwrap(), b"img");
        std::fs::remove_dir_all(root).unwrap();
    }
}
