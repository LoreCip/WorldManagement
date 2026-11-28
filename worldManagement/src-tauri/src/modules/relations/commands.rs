use crate::modules::relations::models::{GraphEdgeData, GraphNodeData, GraphPosition, GraphView};
use crate::services::DbState;
use crate::utils::ResultExt;
use std::collections::HashMap;
use tauri::State;
use uuid::Uuid;

// ---------------------------------------------------------------------------
// NODI
// ---------------------------------------------------------------------------

fn row_to_node(row: &rusqlite::Row) -> rusqlite::Result<GraphNodeData> {
    Ok(GraphNodeData {
        id: row.get(0)?,
        node_type: row.get(1)?,
        character_id: row.get(2)?,
        wiki_article_id: row.get(3)?,
        display_name: row.get(4)?,
        avatar_url: row.get(5)?,
        subtitle: row.get(6)?,
        notes: row.get(7)?,
        birth_year: row.get(8)?,
        death_year: row.get(9)?,
        linked_view_id: row.get(10)?,
    })
}

const NODE_COLUMNS: &str = "id, type, character_id, wiki_article_id, display_name, avatar_url, subtitle, notes, birth_year, death_year, linked_view_id";

#[tauri::command]
pub fn get_all_graph_nodes(state: State<'_, DbState>) -> Result<Vec<GraphNodeData>, String> {
    let conn = state.0.lock().map_str()?;
    let mut stmt = conn
        .prepare(&format!("SELECT {} FROM graph_nodes ORDER BY display_name ASC", NODE_COLUMNS))
        .map_str()?;

    let list = stmt
        .query_map([], row_to_node)
        .map_str()?
        .filter_map(Result::ok)
        .collect();

    Ok(list)
}

#[tauri::command]
pub fn save_graph_node(state: State<'_, DbState>, mut node: GraphNodeData) -> Result<String, String> {
    let conn = state.0.lock().map_str()?;

    if node.id.trim().is_empty() {
        node.id = Uuid::new_v4().to_string();
    }

    conn.execute(
        "INSERT INTO graph_nodes (id, type, character_id, wiki_article_id, display_name, avatar_url, subtitle, notes, birth_year, death_year, linked_view_id, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, CURRENT_TIMESTAMP)
         ON CONFLICT(id) DO UPDATE SET
            type = excluded.type,
            character_id = excluded.character_id,
            wiki_article_id = excluded.wiki_article_id,
            display_name = excluded.display_name,
            avatar_url = excluded.avatar_url,
            subtitle = excluded.subtitle,
            notes = excluded.notes,
            birth_year = excluded.birth_year,
            death_year = excluded.death_year,
            linked_view_id = excluded.linked_view_id,
            updated_at = CURRENT_TIMESTAMP",
        (
            &node.id,
            &node.node_type,
            &node.character_id,
            &node.wiki_article_id,
            &node.display_name,
            &node.avatar_url,
            &node.subtitle,
            &node.notes,
            &node.birth_year,
            &node.death_year,
            &node.linked_view_id,
        ),
    ).map_str()?;

    Ok(node.id)
}

#[tauri::command]
pub fn delete_graph_node(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    // Gli archi collegati vengono rimossi automaticamente (ON DELETE CASCADE).
    conn.execute("DELETE FROM graph_nodes WHERE id = ?1", [&id]).map_str()?;
    Ok(())
}

/// Converte un nodo "placeholder" (o "unknown") in una scheda personaggio vera e propria,
/// mantenendo intatti tutti i legami (archi) esistenti sul grafo.
#[tauri::command]
pub fn promote_node_to_character(
    state: State<'_, DbState>,
    node_id: String,
    system_id: String,
) -> Result<String, String> {
    let mut conn = state.0.lock().map_str()?;
    let tx = conn.transaction().map_str()?;

    let display_name: String = tx
        .query_row("SELECT display_name FROM graph_nodes WHERE id = ?1", [&node_id], |r| r.get(0))
        .map_str()?;

    let sheet_id = Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO character_sheets (id, system_id, name, data_json) VALUES (?1, ?2, ?3, '{}')",
        (&sheet_id, &system_id, &display_name),
    ).map_str()?;

    tx.execute(
        "UPDATE graph_nodes SET type = 'character', character_id = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2",
        (&sheet_id, &node_id),
    ).map_str()?;

    tx.commit().map_str()?;

    Ok(sheet_id)
}

// ---------------------------------------------------------------------------
// ARCHI
// ---------------------------------------------------------------------------

fn row_to_edge(row: &rusqlite::Row) -> rusqlite::Result<GraphEdgeData> {
    Ok(GraphEdgeData {
        id: row.get(0)?,
        source_node_id: row.get(1)?,
        target_node_id: row.get(2)?,
        relation_type: row.get(3)?,
        label: row.get(4)?,
        is_uncertain: row.get::<_, i64>(5)? != 0,
        generational_gap_count: row.get(6)?,
        source_handle: row.get(7)?,
        target_handle: row.get(8)?,
        description: row.get(9)?,
    })
}

const EDGE_COLUMNS: &str = "id, source_node_id, target_node_id, type, label, is_uncertain, generational_gap_count, source_handle, target_handle, description";

#[tauri::command]
pub fn get_all_graph_edges(state: State<'_, DbState>) -> Result<Vec<GraphEdgeData>, String> {
    let conn = state.0.lock().map_str()?;
    let mut stmt = conn.prepare(&format!("SELECT {} FROM graph_edges", EDGE_COLUMNS)).map_str()?;

    let list = stmt
        .query_map([], row_to_edge)
        .map_str()?
        .filter_map(Result::ok)
        .collect();

    Ok(list)
}

/// Con `view_id`, l'arco viene anche aggiunto a quella vista.
#[tauri::command]
pub fn save_graph_edge(
    state: State<'_, DbState>,
    mut edge: GraphEdgeData,
    view_id: Option<String>,
) -> Result<String, String> {
    let conn = state.0.lock().map_str()?;

    if edge.id.trim().is_empty() {
        edge.id = Uuid::new_v4().to_string();
    }

    conn.execute(
        "INSERT INTO graph_edges (id, source_node_id, target_node_id, type, label, is_uncertain, generational_gap_count, source_handle, target_handle, description)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
         ON CONFLICT(id) DO UPDATE SET
            source_node_id = excluded.source_node_id,
            target_node_id = excluded.target_node_id,
            type = excluded.type,
            label = excluded.label,
            is_uncertain = excluded.is_uncertain,
            generational_gap_count = excluded.generational_gap_count,
            source_handle = excluded.source_handle,
            target_handle = excluded.target_handle,
            description = excluded.description",
        (
            &edge.id,
            &edge.source_node_id,
            &edge.target_node_id,
            &edge.relation_type,
            &edge.label,
            edge.is_uncertain as i64,
            &edge.generational_gap_count,
            &edge.source_handle,
            &edge.target_handle,
            &edge.description,
        ),
    ).map_str()?;

    if let Some(view_id) = view_id {
        conn.execute(
            "INSERT OR IGNORE INTO graph_view_edges (view_id, edge_id) VALUES (?1, ?2)",
            (&view_id, &edge.id),
        )
        .map_str()?;
    }

    Ok(edge.id)
}

#[tauri::command]
pub fn delete_graph_edge(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    conn.execute("DELETE FROM graph_edges WHERE id = ?1", [&id]).map_str()?;
    Ok(())
}

// ---------------------------------------------------------------------------
// VISTE
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_all_graph_views(state: State<'_, DbState>) -> Result<Vec<GraphView>, String> {
    let conn = state.0.lock().map_str()?;

    let mut views: Vec<GraphView> = conn
        .prepare("SELECT id, title, description, type FROM graph_views ORDER BY title ASC")
        .map_str()?
        .query_map([], |row| {
            Ok(GraphView {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get(2)?,
                view_type: row.get(3)?,
                node_ids: Vec::new(),
                edge_ids: Vec::new(),
                positions: HashMap::new(),
            })
        })
        .map_str()?
        .filter_map(Result::ok)
        .collect();
    let index: HashMap<String, usize> = views
        .iter()
        .enumerate()
        .map(|(i, v)| (v.id.clone(), i))
        .collect();

    let mut stmt = conn
        .prepare("SELECT view_id, node_id, x, y FROM graph_view_nodes")
        .map_str()?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, Option<f64>>(2)?,
                r.get::<_, Option<f64>>(3)?,
            ))
        })
        .map_str()?;
    for (view_id, node_id, x, y) in rows.filter_map(Result::ok) {
        let Some(&i) = index.get(&view_id) else {
            continue;
        };
        if let (Some(x), Some(y)) = (x, y) {
            views[i]
                .positions
                .insert(node_id.clone(), GraphPosition { x, y });
        }
        views[i].node_ids.push(node_id);
    }

    let mut stmt = conn
        .prepare("SELECT view_id, edge_id FROM graph_view_edges")
        .map_str()?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_str()?;
    for (view_id, edge_id) in rows.filter_map(Result::ok) {
        if let Some(&i) = index.get(&view_id) {
            views[i].edge_ids.push(edge_id);
        }
    }

    Ok(views)
}

#[tauri::command]
pub fn create_graph_view(
    state: State<'_, DbState>,
    title: String,
    view_type: String,
) -> Result<String, String> {
    let conn = state.0.lock().map_str()?;
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO graph_views (id, title, type) VALUES (?1, ?2, ?3)",
        (&id, &title, &view_type),
    )
    .map_str()?;
    Ok(id)
}

#[tauri::command]
pub fn delete_graph_view(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    conn.execute("DELETE FROM graph_views WHERE id = ?1", [&id])
        .map_str()?;
    Ok(())
}

/// Aggiunge un nodo alla vista in quella posizione (o lo sposta, se c'e gia).
#[tauri::command]
pub fn add_node_to_view(
    state: State<'_, DbState>,
    view_id: String,
    node_id: String,
    position: GraphPosition,
) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    conn.execute(
        "INSERT INTO graph_view_nodes (view_id, node_id, x, y) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(view_id, node_id) DO UPDATE SET x = excluded.x, y = excluded.y",
        (&view_id, &node_id, position.x, position.y),
    )
    .map_str()?;
    Ok(())
}

/// Toglie il nodo dalla vista (non dal grafo), insieme agli archi della vista che lo toccano.
#[tauri::command]
pub fn remove_node_from_view(
    state: State<'_, DbState>,
    view_id: String,
    node_id: String,
) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    conn.execute(
        "DELETE FROM graph_view_edges WHERE view_id = ?1 AND edge_id IN
           (SELECT id FROM graph_edges WHERE source_node_id = ?2 OR target_node_id = ?2)",
        (&view_id, &node_id),
    )
    .map_str()?;
    conn.execute(
        "DELETE FROM graph_view_nodes WHERE view_id = ?1 AND node_id = ?2",
        (&view_id, &node_id),
    )
    .map_str()?;
    Ok(())
}

/// Aggiorna le posizioni dei nodi passati; gli altri nodi della vista restano dove sono.
#[tauri::command]
pub fn update_graph_view_positions(
    state: State<'_, DbState>,
    id: String,
    positions: HashMap<String, GraphPosition>,
) -> Result<(), String> {
    let mut conn = state.0.lock().map_str()?;
    let tx = conn.transaction().map_str()?;
    for (node_id, p) in &positions {
        tx.execute(
            "UPDATE graph_view_nodes SET x = ?1, y = ?2 WHERE view_id = ?3 AND node_id = ?4",
            (p.x, p.y, &id, node_id),
        )
        .map_str()?;
    }
    tx.commit().map_str()
}
