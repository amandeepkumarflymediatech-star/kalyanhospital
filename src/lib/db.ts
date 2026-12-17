import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";

declare global {
  var __kalyanMysqlPool: Pool | undefined;
  var __kalyanSchemaChecked: Promise<void> | undefined;
}

export function isMysqlConfigured(): boolean {
  if (process.env.DATABASE_URL) return true;
  return Boolean(process.env.MYSQL_HOST && process.env.MYSQL_USER && process.env.MYSQL_DATABASE);
}

export function getDbPool(): Pool {
  if (!globalThis.__kalyanMysqlPool) {
    const allowPublicKeyRetrieval =
      process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL !== "false";

    if (process.env.DATABASE_URL) {
      globalThis.__kalyanMysqlPool = mysql.createPool({
        uri: process.env.DATABASE_URL,
        allowPublicKeyRetrieval,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        charset: "utf8mb4",
      });
    } else {
      globalThis.__kalyanMysqlPool = mysql.createPool({
        host: process.env.MYSQL_HOST || "127.0.0.1",
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || "root",
        password: process.env.MYSQL_PASSWORD || "",
        database: process.env.MYSQL_DATABASE || "kalyanhospital",
        allowPublicKeyRetrieval,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        charset: "utf8mb4",
      });
    }
  }
  return globalThis.__kalyanMysqlPool;
}

export async function ensureSchemaUpgrades(): Promise<void> {
  if (!isMysqlConfigured()) return;
  if (!globalThis.__kalyanSchemaChecked) {
    globalThis.__kalyanSchemaChecked = (async () => {
      const pool = getDbPool();
      const alterStatements = [
        "ALTER TABLE pages ADD COLUMN is_blog TINYINT(1) NOT NULL DEFAULT 0",
        "ALTER TABLE pages ADD COLUMN is_custom TINYINT(1) NOT NULL DEFAULT 0",
        "ALTER TABLE pages ADD COLUMN category VARCHAR(120) NULL",
        "ALTER TABLE pages ADD COLUMN excerpt TEXT NULL",
        "ALTER TABLE pages ADD COLUMN featured_image VARCHAR(600) NULL",
        "ALTER TABLE pages ADD COLUMN author_name VARCHAR(160) NULL",
        "ALTER TABLE pages ADD COLUMN published_at VARCHAR(40) NULL",
        "ALTER TABLE pages ADD COLUMN body_html LONGTEXT NULL",
        "ALTER TABLE pages ADD COLUMN view_count INT UNSIGNED NOT NULL DEFAULT 0",
        "ALTER TABLE site_globals ADD COLUMN custom_head_scripts LONGTEXT NULL",
        "ALTER TABLE site_globals ADD COLUMN custom_footer_scripts LONGTEXT NULL",
        "ALTER TABLE site_globals ADD COLUMN robots_txt LONGTEXT NULL",
        "ALTER TABLE site_globals ADD COLUMN llms_txt LONGTEXT NULL",
        "ALTER TABLE site_globals ADD COLUMN turnstile_site_key VARCHAR(255) NULL",
        "ALTER TABLE site_globals ADD COLUMN turnstile_secret_key VARCHAR(255) NULL",
        `CREATE TABLE IF NOT EXISTS faqs (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        "ALTER TABLE faqs MODIFY COLUMN placement ENUM('both', 'home', 'faqs_page', 'page', 'all_pages') NOT NULL DEFAULT 'both'",
        "ALTER TABLE faqs ADD COLUMN target_slug VARCHAR(255) NOT NULL DEFAULT ''",
        "ALTER TABLE faqs ADD KEY idx_faqs_target_slug (target_slug, is_active, sort_order)",
        `CREATE TABLE IF NOT EXISTS videos (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      ];
      for (const sql of alterStatements) {
        try {
          await pool.execute(sql);
        } catch (err: unknown) {
          const typedErr = err as { code?: string; fatal?: boolean; message?: string };
          const code = typedErr.code;
          if (
            code === "ER_DUP_FIELDNAME" ||
            code === "ER_DUP_KEYNAME" ||
            code === "ER_NO_SUCH_TABLE"
          ) {
            continue;
          }
          if (
            typedErr.fatal ||
            code === "ECONNREFUSED" ||
            code === "ER_ACCESS_DENIED_ERROR" ||
            code === "PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED"
          ) {
            globalThis.__kalyanSchemaChecked = undefined;
            throw err;
          }
          console.warn("[db schema check]", typedErr.message);
        }
      }
    })();
  }
  return globalThis.__kalyanSchemaChecked;
}

export type SqlParams = Parameters<Pool["execute"]>[1];

export async function dbQuery<T extends RowDataPacket[]>(
  sql: string,
  params?: SqlParams
): Promise<T> {
  const pool = getDbPool();
  const [rows] = await pool.execute<T>(sql, params);
  return rows;
}

export async function dbExecute(
  sql: string,
  params?: SqlParams
): Promise<ResultSetHeader> {
  const pool = getDbPool();
  const [result] = await pool.execute<ResultSetHeader>(sql, params);
  return result;
}
