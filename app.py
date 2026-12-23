from flask import Flask, render_template, jsonify, request
from database.db import get_connection, create_tables
import requests


app = Flask(__name__)

# Create the database tables when the app starts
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


# Find real cafes using OpenStreetMap
@app.route("/api/cafes")
def find_real_cafes():

    location = request.args.get("location", "").strip()
    latitude = request.args.get("lat", type=float)
    longitude = request.args.get("lon", type=float)

    if not location and (latitude is None or longitude is None):
        return jsonify({"error": "Please enter a city."}), 400

    headers = {
        "User-Agent": "BrewAndBeyond/1.0 (cafe discovery student project)"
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

        # Step 2: Ask Overpass for cafes near those coordinates.
        # If the wide search fails, retry with a smaller radius.
        overpass_servers = [
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter"
        ]

        cafes_data = None

        for radius in [15000, 8000]:

            query = f"""
                [out:json][timeout:20];
                (
                    node["amenity"="cafe"](around:{radius},{latitude},{longitude});
                    way["amenity"="cafe"](around:{radius},{latitude},{longitude});
                );
                out center tags;
            """

            for server in overpass_servers:

                try:
                    response = requests.post(
                        server,
                        data={"data": query},
                        headers=headers,
                        timeout=25
                    )

                    response.raise_for_status()
                    cafes_data = response.json()
                    break

                except requests.RequestException as error:
                    print(f"Overpass failed: {server} r={radius} - {error}")

            if cafes_data is not None:
                break

        cafes = []

        if cafes_data is not None:

            for place in cafes_data.get("elements", []):

                tags = place.get("tags", {})
                center = place.get("center", {})

                cafe_latitude = place.get("lat", center.get("lat"))
                cafe_longitude = place.get("lon", center.get("lon"))

                if cafe_latitude is None or cafe_longitude is None:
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
                    "latitude": cafe_latitude,
                    "longitude": cafe_longitude,
                    "phone": tags.get("phone") or tags.get("contact:phone"),
                    "website": tags.get("website") or tags.get("contact:website"),
                    "opening_hours": tags.get("opening_hours"),
                    "cuisine": tags.get("cuisine")
                })

        # Step 3: Backup plan - if Overpass gave us nothing,
        # search Nominatim directly for cafes in the area.
        if not cafes:

            print("Overpass returned nothing, trying Nominatim fallback")

            if location != "near you":
                search_params = {
                    "q": f"cafe in {location}",
                    "format": "jsonv2",
                    "limit": 50,
                    "addressdetails": 1,
                    "extratags": 1
                }
            else:
                search_params = {
                    "q": "cafe",
                    "format": "jsonv2",
                    "limit": 50,
                    "addressdetails": 1,
                    "extratags": 1,
                    "viewbox": (
                        f"{longitude - 0.15},{latitude + 0.15},"
                        f"{longitude + 0.15},{latitude - 0.15}"
                    ),
                    "bounded": 1
                }

            fallback_response = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params=search_params,
                headers=headers,
                timeout=15
            )

            fallback_response.raise_for_status()

            for place in fallback_response.json():

                extra = place.get("extratags") or {}
                display_name = place.get("display_name", "")

                cafes.append({
                    "name": place.get("name") or "Unnamed Cafe",
                    "address": display_name or "Address unavailable",
                    "latitude": float(place["lat"]),
                    "longitude": float(place["lon"]),
                    "phone": extra.get("phone") or extra.get("contact:phone"),
                    "website": extra.get("website") or extra.get("contact:website"),
                    "opening_hours": extra.get("opening_hours"),
                    "cuisine": extra.get("cuisine")
                })

        if not cafes:
            return jsonify({
                "error": "No cafes found for this location. "
                         "Please try another city."
            }), 404

        # Show named cafes first, then ones with contact info
        cafes.sort(
            key=lambda cafe: (
                cafe["name"] == "Unnamed Cafe",
                not cafe["phone"] and not cafe["website"]
            )
        )

        return jsonify({
            "location": location,
            "total": len(cafes),
            "cafes": cafes[:100]
        })

    except requests.RequestException as error:

        print("Cafe search error:", error)

        return jsonify({
            "error": "Unable to contact OpenStreetMap services. "
                     "Please try again."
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


# Get all saved favourites
@app.route("/api/favourites", methods=["GET"])
def get_favourites():

    connection = get_connection()

    rows = connection.execute(
        "SELECT * FROM favourites ORDER BY id DESC"
    ).fetchall()

    connection.close()

    favourites = [dict(row) for row in rows]

    return jsonify(favourites)


# Remove a favourite
@app.route("/api/favourites/<int:favourite_id>", methods=["DELETE"])
def delete_favourite(favourite_id):

    connection = get_connection()

    connection.execute(
        "DELETE FROM favourites WHERE id = ?",
        (favourite_id,)
    )

    connection.commit()
    connection.close()

    return jsonify({
        "message": "Cafe removed from favourites!"
    })


if __name__ == "__main__":
    app.run(debug=True)