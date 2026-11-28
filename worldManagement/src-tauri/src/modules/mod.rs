pub mod characters;
pub mod maps;
pub mod relations;
pub mod settings;
pub mod timeline;
pub mod wiki;
pub mod worlds;

pub fn register_commands() -> impl Fn(tauri::ipc::Invoke) -> bool {
    tauri::generate_handler![
        // Settings
        settings::commands::get_all_settings,
        settings::commands::save_setting,
        // Worlds
        worlds::commands::list_worlds,
        worlds::commands::get_active_world,
        worlds::commands::create_world,
        worlds::commands::switch_world,
        worlds::commands::rename_world,
        worlds::commands::delete_world,
        worlds::commands::export_world_backup,
        worlds::commands::import_world_backup,
        // Comandi Wiki
        wiki::save_image,
        wiki::save_article,
        wiki::get_all_articles,
        wiki::get_wiki_categories,
        wiki::get_all_tags,
        wiki::save_wiki_category,
        wiki::delete_wiki_category,
        wiki::search_wiki,
        wiki::get_article_by_id,
        wiki::delete_article,
        wiki::get_character_sheet_id_by_article,
        wiki::get_map_id_by_article,
        // Comandi Mappe
        maps::delete_map,
        maps::update_map,
        maps::save_map,
        maps::get_all_maps,
        maps::get_map_details,
        maps::add_portal,
        maps::delete_portal,
        maps::read_map_image_bytes,
        maps::read_local_image_bytes,
        // Characters & Systems
        characters::commands::get_game_systems,
        characters::commands::save_game_system,
        characters::commands::delete_game_system,
        characters::commands::get_character_sheets,
        characters::commands::save_character_sheet,
        characters::commands::delete_character_sheet,
        characters::commands::export_character_pdf,
        characters::commands::load_pdf_template,
        characters::commands::upload_pdf_template,
        // Timeline
        timeline::commands::save_timeline_event,
        timeline::commands::get_all_timeline_events,
        timeline::commands::get_timeline_event_by_id,
        timeline::commands::delete_timeline_event,
        timeline::commands::get_timeline_categories,
        timeline::commands::save_timeline_category,
        timeline::commands::delete_timeline_category,
        timeline::commands::get_timeline_views,
        timeline::commands::save_timeline_view,
        timeline::commands::delete_timeline_view,
        timeline::commands::get_campaign_settings,
        timeline::commands::save_campaign_settings,
        timeline::commands::get_timeline_eras,
        timeline::commands::save_timeline_era,
        timeline::commands::delete_timeline_era,
        // Relations
        relations::commands::get_all_graph_nodes,
        relations::commands::save_graph_node,
        relations::commands::delete_graph_node,
        relations::commands::promote_node_to_character,
        relations::commands::get_all_graph_edges,
        relations::commands::save_graph_edge,
        relations::commands::delete_graph_edge,
        relations::commands::get_all_graph_views,
        relations::commands::create_graph_view,
        relations::commands::delete_graph_view,
        relations::commands::add_node_to_view,
        relations::commands::remove_node_from_view,
        relations::commands::update_graph_view_positions
    ]
}
