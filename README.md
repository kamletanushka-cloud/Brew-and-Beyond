# Brew & Beyond

A premium café discovery web application. Search any city or use
your current location to find real cafés on an interactive map,
view contact details, filter results, and curate your own
favourites list — for example, "Tanushka's favourites".

## Features

- City and neighbourhood café search with a dedicated results page
- Nearby café discovery using browser geolocation
- Interactive Leaflet map with a marker for every café
- Café cards with address, cuisine, opening hours, phone and website
- Filters for contact info, website and named cafés
- Personal curated favourites lists stored in SQLite
- Resilient backend: if the main Overpass server times out,
  backup servers are tried automatically

## Tech Stack

- Frontend: HTML, CSS, JavaScript, Leaflet
- Backend: Python, Flask
- Database: SQLite
- Location data: OpenStreetMap, Nominatim, Overpass API
  (all free services, no paid APIs or billing accounts)

## Run Locally

    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    python app.py

Then open http://127.0.0.1:5000 in your browser.

## Screenshots

![Homepage](brew%26b1.png)
![Cafe results with map](brew%26b2.png)
![Tanushka's favourites](brew%26b3.png)
