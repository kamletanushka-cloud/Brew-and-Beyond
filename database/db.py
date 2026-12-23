import sqlite3


def get_connection():
    connection = sqlite3.connect("database/cafes.db")
    connection.row_factory = sqlite3.Row
    return connection


def create_tables():

    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS favourites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cafe_name TEXT NOT NULL,
            address TEXT,
            rating REAL,
            photo TEXT,
            list_name TEXT,
            phone TEXT,
            website TEXT
        )
    """)

    # Add new columns to an existing table, if they are missing
    existing_columns = [
        row["name"]
        for row in connection.execute("PRAGMA table_info(favourites)")
    ]

    for column in ["list_name", "phone", "website"]:
        if column not in existing_columns:
            connection.execute(
                f"ALTER TABLE favourites ADD COLUMN {column} TEXT"
            )

    connection.commit()
    connection.close()

    print("Database and favourites table created successfully!")


if __name__ == "__main__":
    create_tables()