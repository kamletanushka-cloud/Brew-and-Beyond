from flask import Flask, render_template, jsonify, request
from database.db import get_connection, create_tables
import requests

app = Flask(__name__)

# Create database tables when application starts
create_tables()


# Homepage
@app.route("/")
def home():
    return render_template("index.html")


# Favourites page
@app.route("/favourites")
def favourites_page():
    return render_template("favourites.html")
# Results page for a city search
@app.route("/results")
def results_page():
    return render_template("results.html")


# Search real cafes using OpenStreetMap
@app.route("/api/cafes")
def find_real_cafes():

        location = request.args.get("location", "").strip()
    latitude = request.args.get("lat", type=float)
    longitude = request.args.get("lon", type=float)

    if not location and (latitude is None or longitude is None):
        return jsonify({"error": "Please enter a city."}), 400

    headers = {
        "User-Agent": "BrewAndBeyond/1.0"
    }

    try:

        # Step 1: Find coordinates, unless the browser sent them
        if latitude is None or longitude is None:

            geo_response = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": location,
                    "format": "jsonv2",
                    "limit": 1
                },
                headers=headers,
                timeout=15
            )

            geo_response.raise_for_status()
            places = geo_response.json()

            if not places:
                return jsonify({
                    "error": "Location not found."
                }), 404

            latitude = float(places[0]["lat"])
            longitude = float(places[0]["lon"])
        else:
            location = location or "near you"

                               # Step 2: Search for cafes within 15 km using Overpass
        overpass_query = f"""
        [out:json][timeout:25];
        (
          node["amenity"="cafe"](around:15000,{latitude},{longitude});
          way["amenity"="cafe"](around:15000,{latitude},{longitude});
        );
        out center tags;
        """

        # Try the main Overpass server, then free backups
        overpass_servers = [
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter",
        ]

        cafe_data = None
        last_error = None

        for server in overpass_servers:
            try:
                cafe_response = requests.post(
                    server,
                    data={"data": overpass_query},
                    headers=headers,
                    timeout=30
                )
                cafe_response.raise_for_status()
                cafe_data = cafe_response.json()
                break
            except requests.RequestException as error:
                print(f"Overpass server failed: {server} - {error}")
                last_error = error

        if cafe_data is None:
            raise last_error

        # Step 3: Organise cafe information
        cafes = []

        for item in cafe_data.get("elements", []):

            tags = item.get("tags", {})

            cafe_lat = item.get("lat")
            cafe_lon = item.get("lon")

            if cafe_lat is None:
                center = item.get("center", {})
                cafe_lat = center.get("lat")
                cafe_lon = center.get("lon")

            if cafe_lat is None or cafe_lon is None:
                continue

            address_parts = [
                tags.get("addr:housenumber"),
                tags.get("addr:street"),
                tags.get("addr:suburb"),
                tags.get("addr:city")
            ]

            address = ", ".join(
                part for part in address_parts if part
            )

            cafes.append({
                "name": tags.get("name", "Unnamed Cafe"),
                "address": address or "Address unavailable",
                "latitude": cafe_lat,
                "longitude": cafe_lon,
                "phone": tags.get("phone") or tags.get("contact:phone"),
                "website": tags.get("website") or tags.get("contact:website"),
                "opening_hours": tags.get("opening_hours"),
                "cuisine": tags.get("cuisine")
            })

        return jsonify({
            "location": location,
            "total": len(cafes),
            "cafes": cafes[:50]
        })

    except requests.RequestException as error:

        print("Cafe search error:", error)

        return jsonify({
            "error": "Unable to contact OpenStreetMap services. Please try again."
        }), 502


# Save a cafe to favourites
@app.route("/api/favourites", methods=["POST"])
def add_favourite():

    data = request.get_json()

    if not data or not data.get("cafe_name", "").strip():
        return jsonify({"error": "Cafe name is required."}), 400

    cafe_name = data["cafe_name"].strip()
    list_name = (data.get("list_name") or "My favourites").strip()

    connection = get_connection()

    # Do not save the same cafe twice in the same list
    existing = connection.execute(
        """
        SELECT id FROM favourites
        WHERE cafe_name = ? AND list_name = ?
        """,
        (cafe_name, list_name)
    ).fetchone()

    if existing:
        connection.close()
        return jsonify({
            "message": "This cafe is already in your list.",
            "id": existing["id"]
        }), 200

    cursor = connection.execute(
        """
        INSERT INTO favourites
            (cafe_name, address, rating, photo, list_name, phone, website)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cafe_name,
            data.get("address"),
            data.get("rating"),
            data.get("photo"),
            list_name,
            data.get("phone"),
            data.get("website")
        )
    )

    connection.commit()
    favourite_id = cursor.lastrowid
    connection.close()

    return jsonify({
        "message": "Cafe added to favourites!",
        "id": favourite_id
    }), 201
        


# Get all favourite cafes
@app.route("/api/favourites", methods=["GET"])
def get_favourites():

    connection = get_connection()

    favourites = connection.execute(
        "SELECT * FROM favourites ORDER BY id DESC"
    ).fetchall()

    connection.close()

    return jsonify([dict(cafe) for cafe in favourites])


# Remove a cafe from favourites
@app.route("/api/favourites/<int:favourite_id>", methods=["DELETE"])
def delete_favourite(favourite_id):

    connection = get_connection()

    cursor = connection.execute(
        "DELETE FROM favourites WHERE id = ?",
        (favourite_id,)
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        return jsonify({"error": "Favourite not found."}), 404

    return jsonify({"message": "Favourite removed successfully!"})


if __name__ == "__main__":
    app.run(debug=True)