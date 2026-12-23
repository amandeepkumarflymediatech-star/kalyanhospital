-- Kalyan Hospital Next.js MySQL Schema (MySQL 8.0+)

CREATE TABLE IF NOT EXISTS pages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  route VARCHAR(500) NOT NULL,
  url VARCHAR(600) NOT NULL,
  status INT NOT NULL DEFAULT 200,
  in_sitemap TINYINT(1) NOT NULL DEFAULT 1,
  is_blog TINYINT(1) NOT NULL DEFAULT 0,
  is_custom TINYINT(1) NOT NULL DEFAULT 0,
  category VARCHAR(120) NULL,
  excerpt TEXT NULL,
  featured_image VARCHAR(600) NULL,
  author_name VARCHAR(160) NULL,
  published_at VARCHAR(40) NULL,
  lastmod VARCHAR(32) NULL,
  changefreq VARCHAR(32) NULL,
  priority VARCHAR(16) NULL,
  title VARCHAR(512) NULL,
  description TEXT NULL,
  keywords TEXT NULL,
  robots VARCHAR(128) NULL,
  canonical VARCHAR(600) NULL,
  open_graph_json JSON NULL,
  twitter_json JSON NULL,
  other_meta_json JSON NULL,
  json_ld_json JSON NULL,
  h1_json JSON NULL,
  headings_json JSON NULL,
  breadcrumbs_json JSON NULL,
  clean_text LONGTEXT NULL,
  word_count INT NOT NULL DEFAULT 0,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  body_html LONGTEXT NULL,
  main_html LONGTEXT NULL,
  stylesheets_json JSON NULL,
  scripts_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pages_slug (slug),
  UNIQUE KEY uq_pages_route (route),
  KEY idx_pages_status_sitemap (status, in_sitemap),
  KEY idx_pages_blog (is_blog, is_custom, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_globals (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  header_html LONGTEXT NOT NULL,
  footer_html LONGTEXT NOT NULL,
  mobile_sticky_footer_html LONGTEXT NOT NULL,
  custom_head_scripts LONGTEXT NULL,
  custom_footer_scripts LONGTEXT NULL,
  robots_txt LONGTEXT NULL,
  llms_txt LONGTEXT NULL,
  turnstile_site_key VARCHAR(255) NULL,
  turnstile_secret_key VARCHAR(255) NULL,
  hospital_json_ld JSON NULL,
  nav_links_json JSON NULL,
  footer_links_json JSON NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chatbot_config (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  settings_json JSON NOT NULL,
  questions_json JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  inquiry_type VARCHAR(80) NOT NULL,
  name VARCHAR(200) NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(200) NULL,
  city VARCHAR(120) NULL,
  doctor VARCHAR(200) NULL,
  specialty VARCHAR(200) NULL,
  appointment_date VARCHAR(40) NULL,
  appointment_slot VARCHAR(80) NULL,
  subject VARCHAR(300) NULL,
  message TEXT NULL,
  source_page VARCHAR(600) NULL,
  payload_json JSON NOT NULL,
  mail_sent TINYINT(1) NOT NULL DEFAULT 0,
  mail_message_id VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_inquiries_type_created (inquiry_type, created_at),
  KEY idx_inquiries_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chatbot_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id VARCHAR(120) NOT NULL,
  category VARCHAR(80) NULL,
  condition_tag VARCHAR(80) NULL,
  is_partial TINYINT(1) NOT NULL DEFAULT 0,
  visitor_name VARCHAR(200) NULL,
  visitor_phone VARCHAR(40) NULL,
  visitor_email VARCHAR(200) NULL,
  answers_json JSON NOT NULL,
  mail_sent TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_chatbot_session (session_id),
  KEY idx_chatbot_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  question VARCHAR(500) NOT NULL,
  answer_html LONGTEXT NOT NULL,
  category VARCHAR(120) NOT NULL DEFAULT 'Orthopedics',
  placement ENUM('both', 'home', 'faqs_page', 'page', 'all_pages') NOT NULL DEFAULT 'both',
  target_slug VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_faqs_active_order (is_active, placement, sort_order),
  KEY idx_faqs_target_slug (target_slug, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS videos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  youtube_id VARCHAR(32) NOT NULL,
  title VARCHAR(500) NOT NULL,
  description TEXT NULL,
  category VARCHAR(120) NOT NULL DEFAULT 'Orthopedics',
  thumbnail_url VARCHAR(600) NOT NULL,
  published_at VARCHAR(40) NOT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_videos_youtube_id (youtube_id),
  KEY idx_videos_active_published (is_active, published_at),
  KEY idx_videos_category (category, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
