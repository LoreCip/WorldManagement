use crate::db::delete_image_if_unused;
use crate::modules::wiki::models::{Article, ArticleMeta, SearchResultItem, WikiCategory};
use crate::services::{extract_image_filenames, AppPathsState, DbState};
use crate::utils::ResultExt;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub fn save_image(paths_state: State<'_, AppPathsState>, file_path: String) -> Result<String, String> {
    let paths = paths_state.0.lock().map_str()?.clone();
    crate::services::save_image(&paths, &file_path)
}

#[tauri::command]
pub fn save_article(state: State<'_, DbState>, mut article: Article) -> Result<String, String> {
    let mut conn = state.0.lock().map_str()?;

    if article.meta.id.trim().is_empty() {
        article.meta.id = Uuid::new_v4().to_string();
    }

    let tx = conn.transaction().map_str()?;

    tx.execute(
        "INSERT OR REPLACE INTO wiki_articles (id, title, content, category, updated_at) 
         VALUES (?1, ?2, ?3, ?4, CURRENT_TIMESTAMP)",
        (
            &article.meta.id,
            &article.meta.title,
            &article.content,
            &article.meta.category,
        ),
    )
    .map_str()?;

    // Una categoria assegnata ha sempre la sua riga (col colore di default se nuova).
    tx.execute(
        "INSERT OR IGNORE INTO wiki_categories (name, color) VALUES (?1, '#c9a15a')",
        [&article.meta.category],
    )
    .map_str()?;

    tx.execute(
        "DELETE FROM article_tags WHERE article_id = ?1",
        [&article.meta.id],
    )
    .map_str()?;

    for tag_name in &article.tags {
        let tag_name_clean = tag_name.trim().to_lowercase();
        if tag_name_clean.is_empty() {
            continue;
        }

        let tag_id = Uuid::new_v4().to_string();

        let _ = tx.execute(
            "INSERT OR IGNORE INTO tags (id, name) VALUES (?1, ?2)",
            (&tag_id, &tag_name_clean),
        );

        tx.execute(
            "INSERT OR IGNORE INTO article_tags (article_id, tag_id) 
             SELECT ?1, id FROM tags WHERE name = ?2",
            (&article.meta.id, &tag_name_clean),
        )
        .map_str()?;
    }

    tx.commit().map_str()?;

    Ok(article.meta.id)
}

/// Tag dell'articolo `a`, separati da char(31) (un tag non puo contenerlo).
const TAGS_OF_A: &str = "(SELECT GROUP_CONCAT(t.name, char(31)) FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = a.id)";

fn split_tags(joined: Option<String>) -> Vec<String> {
    joined
        .map(|s| s.split('\u{1f}').map(String::from).collect())
        .unwrap_or_default()
}

#[tauri::command]
pub fn get_wiki_categories(state: State<'_, DbState>) -> Result<Vec<WikiCategory>, String> {
    let conn = state.0.lock().map_str()?;
    let mut stmt = conn
        .prepare(
            "SELECT c.name, c.color, (SELECT COUNT(*) FROM wiki_articles a WHERE a.category = c.name)
             FROM wiki_categories c ORDER BY c.name COLLATE NOCASE",
        )
        .map_str()?;
    let list = stmt
        .query_map([], |row| {
            Ok(WikiCategory {
                name: row.get(0)?,
                color: row.get(1)?,
                count: row.get(2)?,
            })
        })
        .map_str()?
        .filter_map(Result::ok)
        .collect();
    Ok(list)
}

/// Crea la categoria o, se esiste gia, ne cambia il colore.
#[tauri::command]
pub fn save_wiki_category(state: State<'_, DbState>, name: String, color: String) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Nome categoria vuoto".into());
    }
    let conn = state.0.lock().map_str()?;
    conn.execute(
        "INSERT INTO wiki_categories (name, color) VALUES (?1, ?2)
         ON CONFLICT(name) DO UPDATE SET color = excluded.color",
        (name, &color),
    )
    .map_str()?;
    Ok(())
}

/// Elimina la categoria solo se nessun articolo la usa.
#[tauri::command]
pub fn delete_wiki_category(state: State<'_, DbState>, name: String) -> Result<(), String> {
    let conn = state.0.lock().map_str()?;
    let deleted = conn
        .execute(
            "DELETE FROM wiki_categories WHERE name = ?1
             AND NOT EXISTS (SELECT 1 FROM wiki_articles WHERE category = ?1)",
            [&name],
        )
        .map_str()?;
    if deleted == 0 {
        return Err("Categoria in uso o inesistente".into());
    }
    Ok(())
}

/// Tag usati da almeno un articolo, dal piu usato (per i suggerimenti dell'editor).
#[tauri::command]
pub fn get_all_tags(state: State<'_, DbState>) -> Result<Vec<String>, String> {
    let conn = state.0.lock().map_str()?;
    let mut stmt = conn
        .prepare(
            "SELECT t.name FROM tags t JOIN article_tags at ON at.tag_id = t.id
             GROUP BY t.id ORDER BY COUNT(*) DESC, t.name",
        )
        .map_str()?;
    let tags = stmt
        .query_map([], |row| row.get(0))
        .map_str()?
        .filter_map(Result::ok)
        .collect();
    Ok(tags)
}

#[tauri::command]
pub fn get_all_articles(state: State<'_, DbState>) -> Result<Vec<SearchResultItem>, String> {
    let conn = state.0.lock().map_str()?;
    let mut stmt = conn
        .prepare(&format!(
            "SELECT a.id, a.title, a.category, SUBSTR(a.content, 1, 100), {TAGS_OF_A} FROM wiki_articles a ORDER BY a.updated_at DESC"
        ))
        .map_str()?;

    let list = stmt
        .query_map([], |row| {
            Ok(SearchResultItem {
                meta: ArticleMeta {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    category: row.get(2)?,
                },
                snippet: row.get(3)?,
                tags: split_tags(row.get(4)?),
            })
        })
        .map_str()?
        .filter_map(Result::ok)
        .collect();

    Ok(list)
}

/// Query FTS5 dal testo libero: ogni parola tra virgolette (niente errori di sintassi
/// con `"`, `-`, `:`...) e cercata come prefisso; senza contenuto, solo nei titoli.
fn fts_prefix_query(text: &str, include_content: bool) -> Option<String> {
    let terms: Vec<String> = text
        .split_whitespace()
        .map(|w| format!("\"{}\"*", w.replace('"', "\"\"")))
        .collect();
    if terms.is_empty() {
        return None;
    }
    let joined = terms.join(" ");
    Some(if include_content { joined } else { format!("title : ({joined})") })
}

#[tauri::command]
pub fn search_wiki(
    state: State<'_, DbState>,
    query: String,
    include_content: bool,
) -> Result<Vec<SearchResultItem>, String> {
    let Some(fts_query) = fts_prefix_query(&query, include_content) else {
        return Ok(Vec::new());
    };
    let conn = state.0.lock().map_str()?;

    let mut stmt = conn.prepare(
        &format!("SELECT a.id, a.title, a.category, snippet(wiki_fts, 1, '<mark>', '</mark>', '...', 15) as snippet, {TAGS_OF_A}
         FROM wiki_fts f
         JOIN wiki_articles a ON f.rowid = a.rowid
         WHERE wiki_fts MATCH ?1
         ORDER BY rank
         LIMIT 30")
    ).map_str()?;

    let results = stmt
        .query_map([&fts_query], |row| {
            Ok(SearchResultItem {
                meta: ArticleMeta {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    category: row.get(2)?,
                },
                snippet: row.get(3)?,
                tags: split_tags(row.get(4)?),
            })
        })
        .map_str()?
        .filter_map(Result::ok)
        .collect();

    Ok(results)
}

#[tauri::command]
pub fn get_article_by_id(state: State<'_, DbState>, id: String) -> Result<Article, String> {
    let conn = state.0.lock().map_str()?;

    let meta_and_content = conn
        .query_row(
            "SELECT id, title, content, category FROM wiki_articles WHERE id = ?1",
            [&id],
            |row| {
                Ok((
                    ArticleMeta {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        category: row.get(3)?,
                    },
                    row.get::<_, String>(2)?,
                ))
            },
        )
        .map_str()?;

    let mut tag_stmt = conn
        .prepare("SELECT t.name FROM tags t JOIN article_tags at ON t.id = at.tag_id WHERE at.article_id = ?1")
        .map_str()?;

    let tags = tag_stmt
        .query_map([&id], |row| row.get::<_, String>(0))
        .map_str()?
        .filter_map(Result::ok)
        .collect();

    Ok(Article {
        meta: meta_and_content.0,
        content: meta_and_content.1,
        tags,
    })
}

#[tauri::command]
pub fn delete_article(
    state: State<'_, DbState>,
    paths_state: State<'_, AppPathsState>,
    id: String,
) -> Result<(), String> {
    let paths = paths_state.0.lock().map_str()?.clone();
    let conn = state.0.lock().map_str()?;

    let content: Option<String> = conn
        .query_row(
            "SELECT content FROM wiki_articles WHERE id = ?1",
            [&id],
            |row| row.get(0),
        )
        .ok();

    conn.execute("DELETE FROM wiki_articles WHERE id = ?1", [&id])
        .map_str()?;

    if let Some(content) = content {
        for filename in extract_image_filenames(&content) {
            delete_image_if_unused(&conn, &paths.media_dir, &filename);
        }
    }

    Ok(())
}

#[tauri::command]
pub fn get_character_sheet_id_by_article(
    article_id: String,
    db: State<'_, DbState>,
) -> Result<Option<String>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare("SELECT id FROM character_sheets WHERE article_id = ?1 LIMIT 1")
        .map_err(|e| e.to_string())?;

    let mut rows = stmt.query([&article_id]).map_err(|e| e.to_string())?;

    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let sheet_id: String = row.get(0).map_err(|e| e.to_string())?;
        Ok(Some(sheet_id))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn get_map_id_by_article(
    article_id: String,
    db: State<'_, DbState>,
) -> Result<Option<String>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare("SELECT id FROM maps WHERE article_id = ?1 LIMIT 1")
        .map_err(|e| e.to_string())?;

    let mut rows = stmt.query([&article_id]).map_err(|e| e.to_string())?;

    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let map_id: String = row.get(0).map_err(|e| e.to_string())?;
        Ok(Some(map_id))
    } else {
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::fts_prefix_query;
    use crate::db::init_database;
    use rusqlite::Connection;

    fn matches(conn: &Connection, text: &str, include_content: bool) -> Vec<String> {
        let q = fts_prefix_query(text, include_content).unwrap();
        let mut stmt = conn
            .prepare("SELECT title FROM wiki_fts WHERE wiki_fts MATCH ?1 ORDER BY title")
            .unwrap();
        let rows = stmt.query_map([q], |r| r.get(0)).unwrap();
        rows.map(Result::unwrap).collect()
    }

    #[test]
    fn search_handles_symbols_and_title_only() {
        let conn = Connection::open_in_memory().unwrap();
        init_database(&conn).unwrap();
        conn.execute_batch(
            "INSERT INTO wiki_articles (id, title, content) VALUES
               ('1', 'Drago rosso', 'vive sui monti'),
               ('2', 'Monti Grigi', 'regno del drago');",
        )
        .unwrap();

        assert_eq!(matches(&conn, "drag", true), ["Drago rosso", "Monti Grigi"]);
        assert_eq!(matches(&conn, "drag", false), ["Drago rosso"]);
        assert_eq!(matches(&conn, "drago \"rosso -", true), ["Drago rosso"]);
        assert!(fts_prefix_query("   ", true).is_none());
    }
}
