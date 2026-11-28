use crate::modules::relations::models::GraphPosition;
use rusqlite::Connection;
use std::collections::HashMap;
use uuid::Uuid;

pub fn init_database(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
        );

        -- TABELLE WIKI
        CREATE TABLE IF NOT EXISTS wiki_articles (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Generale',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS wiki_fts USING fts5(
            title,
            content,
            category,
            content='wiki_articles',
            content_rowid='rowid'
        );

        CREATE TRIGGER IF NOT EXISTS wiki_ai AFTER INSERT ON wiki_articles BEGIN
            INSERT INTO wiki_fts(rowid, title, content, category) VALUES (new.rowid, new.title, new.content, new.category);
        END;

        CREATE TRIGGER IF NOT EXISTS wiki_ad AFTER DELETE ON wiki_articles BEGIN
            INSERT INTO wiki_fts(wiki_fts, rowid, title, content, category) VALUES('delete', old.rowid, old.title, old.content, old.category);
        END;

        CREATE TRIGGER IF NOT EXISTS wiki_au AFTER UPDATE ON wiki_articles BEGIN
            INSERT INTO wiki_fts(wiki_fts, rowid, title, content, category) VALUES('delete', old.rowid, old.title, old.content, old.category);
            INSERT INTO wiki_fts(rowid, title, content, category) VALUES (new.rowid, new.title, new.content, new.category);
        END;

        -- Categorie degli articoli: gli articoli le richiamano per nome (wiki_articles.category).
        CREATE TABLE IF NOT EXISTS wiki_categories (
            name TEXT PRIMARY KEY NOT NULL,
            color TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tags (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT UNIQUE NOT NULL
        );

        CREATE TABLE IF NOT EXISTS article_tags (
            article_id TEXT REFERENCES wiki_articles(id) ON DELETE CASCADE,
            tag_id TEXT REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (article_id, tag_id)
        );

        -- TABELLE MAPPE
        CREATE TABLE IF NOT EXISTS maps (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            image_path TEXT NOT NULL,
            parent_map_id TEXT,
            article_id TEXT,
            width INTEGER DEFAULT 0,
            height INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(parent_map_id) REFERENCES maps(id) ON DELETE SET NULL,
            FOREIGN KEY(article_id) REFERENCES wiki_articles(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS map_portals (
            id TEXT PRIMARY KEY,
            source_map_id TEXT NOT NULL,
            target_map_id TEXT NOT NULL,
            article_id TEXT,
            x REAL NOT NULL,
            y REAL NOT NULL,
            label TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(source_map_id) REFERENCES maps(id) ON DELETE CASCADE,
            FOREIGN KEY(target_map_id) REFERENCES maps(id) ON DELETE CASCADE
        );

        -- TABELLE SCHEDE E MOTORI DI GIOCO
        CREATE TABLE IF NOT EXISTS game_systems (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL UNIQUE,
            description TEXT,
            schema_json TEXT NOT NULL,
            markdown_template TEXT NOT NULL,
            is_builtin INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS character_sheets (
            id TEXT PRIMARY KEY NOT NULL,
            system_id TEXT NOT NULL,
            article_id TEXT,
            name TEXT NOT NULL,
            data_json TEXT NOT NULL DEFAULT '{}',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(system_id) REFERENCES game_systems(id) ON DELETE RESTRICT,
            FOREIGN KEY(article_id) REFERENCES wiki_articles(id) ON DELETE SET NULL
        );

        -- TABELLA TIMELINE
        CREATE TABLE IF NOT EXISTS timeline_categories (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT UNIQUE NOT NULL,
            color TEXT NOT NULL,
            icon TEXT NOT NULL DEFAULT '📌'
        );

        CREATE TABLE IF NOT EXISTS timeline_events (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            time_value INTEGER NOT NULL,
            end_time_value INTEGER,
            precision TEXT NOT NULL DEFAULT 'day',
            article_id TEXT,
            map_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(article_id) REFERENCES wiki_articles(id) ON DELETE SET NULL,
            FOREIGN KEY(map_id) REFERENCES maps(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_timeline_events_time_value
            ON timeline_events(time_value);

        CREATE TABLE IF NOT EXISTS timeline_views (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            center_value INTEGER NOT NULL,
            pixels_per_day REAL NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS campaign_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            current_date_value INTEGER
        );

        CREATE TABLE IF NOT EXISTS timeline_eras (
            id TEXT PRIMARY KEY NOT NULL,
            label TEXT NOT NULL,
            start_value INTEGER NOT NULL,
            end_value INTEGER NOT NULL,
            color TEXT NOT NULL DEFAULT '#8a6fd1'
        );

        -- TABELLE ALBERI GENEALOGICI & MAPPE RELAZIONALI
        CREATE TABLE IF NOT EXISTS graph_nodes (
            id TEXT PRIMARY KEY NOT NULL,
            type TEXT NOT NULL DEFAULT 'placeholder',
            character_id TEXT,
            wiki_article_id TEXT,
            display_name TEXT NOT NULL,
            avatar_url TEXT,
            subtitle TEXT,
            notes TEXT,
            birth_year INTEGER,
            death_year INTEGER,
            linked_view_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(character_id) REFERENCES character_sheets(id) ON DELETE SET NULL,
            FOREIGN KEY(wiki_article_id) REFERENCES wiki_articles(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS graph_edges (
            id TEXT PRIMARY KEY NOT NULL,
            source_node_id TEXT NOT NULL,
            target_node_id TEXT NOT NULL,
            type TEXT NOT NULL DEFAULT 'custom',
            label TEXT,
            is_uncertain INTEGER NOT NULL DEFAULT 0,
            generational_gap_count INTEGER,
            source_handle TEXT,
            target_handle TEXT,
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(source_node_id) REFERENCES graph_nodes(id) ON DELETE CASCADE,
            FOREIGN KEY(target_node_id) REFERENCES graph_nodes(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_graph_edges_source ON graph_edges(source_node_id);
        CREATE INDEX IF NOT EXISTS idx_graph_edges_target ON graph_edges(target_node_id);

        CREATE TABLE IF NOT EXISTS graph_views (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            type TEXT NOT NULL DEFAULT 'genealogy',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        -- Nodi e archi di ogni vista. Le cascade tolgono da sole le righe di nodi,
        -- archi o viste cancellati. x/y NULL = nodo senza posizione salvata.
        CREATE TABLE IF NOT EXISTS graph_view_nodes (
            view_id TEXT NOT NULL REFERENCES graph_views(id) ON DELETE CASCADE,
            node_id TEXT NOT NULL REFERENCES graph_nodes(id) ON DELETE CASCADE,
            x REAL,
            y REAL,
            PRIMARY KEY (view_id, node_id)
        );

        CREATE TABLE IF NOT EXISTS graph_view_edges (
            view_id TEXT NOT NULL REFERENCES graph_views(id) ON DELETE CASCADE,
            edge_id TEXT NOT NULL REFERENCES graph_edges(id) ON DELETE CASCADE,
            PRIMARY KEY (view_id, edge_id)
        );
        "
    )?;

    ensure_default_game_systems_exist(conn)?;
    // Migrazioni per DB creati prima che queste colonne esistessero.
    // category_id senza REFERENCES: SQLite non la applica in modo affidabile
    // via ALTER TABLE su tabelle gia popolate ("soft link", come map_portals.article_id).
    add_column_if_missing(
        conn,
        "character_sheets",
        "sheet_variant",
        "TEXT NOT NULL DEFAULT 'pg'",
    )?;
    add_column_if_missing(conn, "timeline_events", "category_id", "TEXT")?;
    add_column_if_missing(conn, "graph_nodes", "linked_view_id", "TEXT")?;
    add_column_if_missing(conn, "graph_edges", "source_handle", "TEXT")?;
    add_column_if_missing(conn, "graph_edges", "target_handle", "TEXT")?;
    add_column_if_missing(conn, "graph_edges", "description", "TEXT")?;
    migrate_graph_view_json(conn)?;
    ensure_default_timeline_categories_exist(conn)?;
    ensure_wiki_categories_exist(conn)?;
    ensure_campaign_settings_row_exists(conn)?;
    Ok(())
}

fn has_column(conn: &Connection, table: &str, column: &str) -> Result<bool, rusqlite::Error> {
    Ok(conn
        .prepare(&format!("PRAGMA table_info({table})"))?
        .query_map([], |row| row.get::<_, String>(1))?
        .filter_map(|r| r.ok())
        .any(|c| c == column))
}

fn add_column_if_missing(
    conn: &Connection,
    table: &str,
    column: &str,
    ddl: &str,
) -> Result<(), rusqlite::Error> {
    if !has_column(conn, table, column)? {
        conn.execute(
            &format!("ALTER TABLE {table} ADD COLUMN {column} {ddl}"),
            [],
        )?;
    }
    Ok(())
}

/// Le viste salvavano nodi, archi e posizioni come JSON dentro graph_views:
/// li sposta in graph_view_nodes/graph_view_edges (saltando gli id di elementi
/// gia cancellati) e toglie le colonne vecchie. Gira una volta sola per DB.
fn migrate_graph_view_json(conn: &Connection) -> Result<(), rusqlite::Error> {
    if !has_column(conn, "graph_views", "node_ids")? {
        return Ok(());
    }
    let tx = conn.unchecked_transaction()?;
    let views: Vec<(String, String, String, String)> = tx
        .prepare("SELECT id, node_ids, edge_ids, positions FROM graph_views")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<Result<_, _>>()?;

    for (view_id, node_ids, edge_ids, positions) in views {
        let node_ids: Vec<String> = serde_json::from_str(&node_ids).unwrap_or_default();
        let edge_ids: Vec<String> = serde_json::from_str(&edge_ids).unwrap_or_default();
        let positions: HashMap<String, GraphPosition> =
            serde_json::from_str(&positions).unwrap_or_default();

        for node_id in node_ids {
            let pos = positions.get(&node_id);
            tx.execute(
                "INSERT OR IGNORE INTO graph_view_nodes (view_id, node_id, x, y)
                 SELECT ?1, id, ?3, ?4 FROM graph_nodes WHERE id = ?2",
                (&view_id, &node_id, pos.map(|p| p.x), pos.map(|p| p.y)),
            )?;
        }
        for edge_id in edge_ids {
            tx.execute(
                "INSERT OR IGNORE INTO graph_view_edges (view_id, edge_id)
                 SELECT ?1, id FROM graph_edges WHERE id = ?2",
                (&view_id, &edge_id),
            )?;
        }
    }

    for column in [
        "node_ids",
        "edge_ids",
        "positions",
        "focus_node_id",
        "focus_depth",
    ] {
        tx.execute(&format!("ALTER TABLE graph_views DROP COLUMN {column}"), [])?;
    }
    tx.commit()
}

pub fn ensure_campaign_settings_row_exists(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute(
        "INSERT OR IGNORE INTO campaign_settings (id, current_date_value) VALUES (1, NULL)",
        [],
    )?;
    Ok(())
}

/// Categorie wiki: le quattro predefinite alla prima creazione, poi ogni categoria
/// gia usata da un articolo ma senza riga (es. create prima di questa tabella).
pub fn ensure_wiki_categories_exist(conn: &Connection) -> Result<(), rusqlite::Error> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM wiki_categories", [], |row| row.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "INSERT INTO wiki_categories (name, color) VALUES
                ('Lore', '#c9a15a'), ('Personaggio', '#b6544a'),
                ('Luogo', '#5f9484'), ('Fazione', '#7579ad');",
        )?;
    }
    conn.execute(
        "INSERT OR IGNORE INTO wiki_categories (name, color)
         SELECT DISTINCT category, '#c9a15a' FROM wiki_articles WHERE category <> ''",
        [],
    )?;
    Ok(())
}

/// Categorie predefinite alla prima creazione del DB (l'utente può rinominarle,
/// cambiarne colore/icona o eliminarle liberamente).
pub fn ensure_default_timeline_categories_exist(conn: &Connection) -> Result<(), rusqlite::Error> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM timeline_categories", [], |row| {
        row.get(0)
    })?;

    if count == 0 {
        let defaults = [
            ("Politica", "#8a6fd1", "👑"),
            ("Guerra", "#c0524a", "⚔️"),
            ("Nascita e Morte", "#5a9e6f", "🕯️"),
            ("Scoperta", "#4a90c0", "🔭"),
            ("Evento Naturale", "#c9a15a", "🌪️"),
        ];
        for (name, color, icon) in defaults {
            let id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO timeline_categories (id, name, color, icon) VALUES (?1, ?2, ?3, ?4)",
                (&id, name, color, icon),
            )?;
        }
    }

    Ok(())
}

pub fn is_image_referenced(conn: &Connection, filename: &str) -> bool {
    let like_pattern = format!("%{}%", filename);
    let count: i64 = conn
        .query_row(
            "SELECT (SELECT COUNT(*) FROM maps WHERE image_path LIKE ?1) + 
                    (SELECT COUNT(*) FROM wiki_articles WHERE content LIKE ?1)",
            [&like_pattern],
            |row| row.get(0),
        )
        .unwrap_or(0);

    count > 0
}

pub fn delete_image_if_unused(
    conn: &Connection,
    media_dir: &std::path::Path,
    path_or_filename: &str,
) {
    if let Some(filename) = std::path::Path::new(path_or_filename)
        .file_name()
        .map(|f| f.to_string_lossy())
    {
        if !is_image_referenced(conn, &filename) {
            let file_path = media_dir.join(filename.as_ref());
            if let Err(e) = std::fs::remove_file(&file_path) {
                eprintln!(
                    "Attenzione: impossibile eliminare il file {}: {}",
                    filename, e
                );
            }
        }
    }
}

pub fn ensure_default_game_systems_exist(conn: &Connection) -> Result<(), rusqlite::Error> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM game_systems", [], |row| row.get(0))?;

    if count == 0 {
        let dnd5e_id = Uuid::new_v4().to_string();

        let schema_json = serde_json::json!({
            "pdf_template": "DnD_5E_pg.pdf",
            "fields": []
        })
        .to_string();

        let markdown_template = "# {{name}}\n\nScheda Personaggio D&D 5e compilabile in PDF.";

        conn.execute(
            "INSERT INTO game_systems (id, name, description, schema_json, markdown_template, is_builtin)
             VALUES (?1, ?2, ?3, ?4, ?5, 1)",
            (
                &dnd5e_id,
                "D&D 5e (PDF Nativo)",
                "Scheda personaggio ufficiale D&D 5e in formato PDF interattivo",
                &schema_json,
                markdown_template,
            ),
        )?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adopts_categories_already_used_by_articles() {
        let conn = Connection::open_in_memory().unwrap();
        init_database(&conn).unwrap();
        conn.execute_batch(
            "INSERT INTO wiki_articles (id, title, content, category) VALUES ('1', 'Shiva', '', 'Divinità');",
        )
        .unwrap();
        ensure_wiki_categories_exist(&conn).unwrap();
        let names: Vec<String> = conn
            .prepare("SELECT name FROM wiki_categories ORDER BY name")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        assert_eq!(names, ["Divinità", "Fazione", "Lore", "Luogo", "Personaggio"]);
    }

    #[test]
    fn migrates_graph_view_json_into_tables() {
        let conn = Connection::open_in_memory().unwrap();
        init_database(&conn).unwrap();
        // Rimette graph_views nella forma vecchia, con un id orfano per nodi e archi.
        conn.execute_batch(
            r#"ALTER TABLE graph_views ADD COLUMN focus_node_id TEXT;
             ALTER TABLE graph_views ADD COLUMN focus_depth INTEGER;
             ALTER TABLE graph_views ADD COLUMN node_ids TEXT NOT NULL DEFAULT '[]';
             ALTER TABLE graph_views ADD COLUMN edge_ids TEXT NOT NULL DEFAULT '[]';
             ALTER TABLE graph_views ADD COLUMN positions TEXT NOT NULL DEFAULT '{}';
             INSERT INTO graph_nodes (id, display_name) VALUES ('a', 'A'), ('b', 'B');
             INSERT INTO graph_edges (id, source_node_id, target_node_id) VALUES ('e', 'a', 'b');
             INSERT INTO graph_views (id, title, node_ids, edge_ids, positions) VALUES
               ('v', 'V', '["a","b","gone"]', '["e","gone"]', '{"a":{"x":1.5,"y":2}}');"#,
        )
        .unwrap();

        migrate_graph_view_json(&conn).unwrap();

        let nodes: Vec<(String, Option<f64>, Option<f64>)> = conn
            .prepare("SELECT node_id, x, y FROM graph_view_nodes ORDER BY node_id")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            nodes,
            vec![("a".into(), Some(1.5), Some(2.0)), ("b".into(), None, None)]
        );

        let edges: i64 = conn
            .query_row("SELECT COUNT(*) FROM graph_view_edges", [], |r| r.get(0))
            .unwrap();
        assert_eq!(edges, 1);
        assert!(!has_column(&conn, "graph_views", "node_ids").unwrap());

        // Cancellare un nodo lo toglie dalla vista, insieme ai suoi archi.
        conn.execute("DELETE FROM graph_nodes WHERE id = 'a'", [])
            .unwrap();
        let left: i64 = conn
            .query_row(
                "SELECT (SELECT COUNT(*) FROM graph_view_nodes) + (SELECT COUNT(*) FROM graph_view_edges)",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(left, 1);
    }
}
