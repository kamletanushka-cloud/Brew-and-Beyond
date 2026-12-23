// =====================================
// BREW & BEYOND
// Results Page: Map, Cards, Filters
// Cafe data is fetched directly from
// OpenStreetMap by the browser.
// =====================================

const resultsHeading = document.getElementById("results-heading");
const resultsSubtitle = document.getElementById("results-subtitle");
const cafeResults = document.getElementById("cafe-results");
const curatorName = document.getElementById("curator-name");

const filterContact = document.getElementById("filter-contact");
const filterWebsite = document.getElementById("filter-website");
const filterNamed = document.getElementById("filter-named");

let allCafes = [];
let currentLocation = "";


// Remember the curator's name between visits
curatorName.value = localStorage.getItem("curatorName") || "";

curatorName.addEventListener("input", function() {
    localStorage.setItem("curatorName", curatorName.value.trim());
});


// Turn a name into a list title, e.g. "Tanushka's favourites"
function getListName() {

    const name = curatorName.value.trim();

    if (!name) {
        return "My favourites";
    }

    return name.endsWith("s")
        ? `${name}' favourites`
        : `${name}'s favourites`;
}


// Save a cafe to the curator's list
async function saveFavourite(cafe, button) {

    button.disabled = true;
    button.textContent = "Saving...";

    try {

        const response = await fetch("/api/favourites", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                cafe_name: cafe.name,
                address: cafe.address,
                list_name: getListName(),
                phone: cafe.phone,
                website: cafe.website
            })
        });

        if (!response.ok) {
            throw new Error("Could not save this cafe.");
        }

        button.textContent = "♥ Saved";

    } catch (error) {

        button.disabled = false;
        button.textContent = "♡ Save to my list";
        console.error(error);

    }
}


// ---- Map setup ----
const map = L.map("cafe-map").setView([22.7196, 75.8577], 12);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">' +
        "OpenStreetMap</a> contributors"
}).addTo(map);

const markerLayer = L.layerGroup().addTo(map);


// Put markers on the map for the cafes being shown
function updateMap(cafes) {

    markerLayer.clearLayers();

    const bounds = [];

    cafes.forEach(function(cafe) {

        const popup = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = cafe.name;
        popup.appendChild(title);

        const address = document.createElement("div");
        address.textContent = cafe.address;
        popup.appendChild(address);

        if (cafe.phone) {
            const phone = document.createElement("div");
            phone.textContent = cafe.phone;
            popup.appendChild(phone);
        }

        L.marker([cafe.latitude, cafe.longitude])
            .bindPopup(popup)
            .addTo(markerLayer);

        bounds.push([cafe.latitude, cafe.longitude]);

    });

    if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [40, 40] });
    }
}


// Apply the ticked filters
function getFilteredCafes() {

    return allCafes.filter(function(cafe) {

        if (filterContact.checked && !cafe.phone && !cafe.website) {
            return false;
        }

        if (filterWebsite.checked && !cafe.website) {
            return false;
        }

        if (filterNamed.checked && cafe.name === "Unnamed Cafe") {
            return false;
        }

        return true;
    });
}


// Build cafe cards and update the map
function displayCafes() {

    const cafes = getFilteredCafes();

    cafeResults.innerHTML = "";

    resultsHeading.textContent = `Cafes in ${currentLocation}`;
    resultsSubtitle.textContent =
        `Showing ${cafes.length} of ${allCafes.length} ` +
        "coffee spots worth discovering.";

    updateMap(cafes);

    if (cafes.length === 0) {
        cafeResults.textContent =
            "No cafes match these filters. Try unticking one.";
        return;
    }

    const grid = document.createElement("div");
    grid.className = "cafe-grid";
    cafeResults.appendChild(grid);

    cafes.forEach(function(cafe) {

        const card = document.createElement("article");
        card.className = "cafe-card";

        const name = document.createElement("h3");
        name.textContent = cafe.name;
        card.appendChild(name);

        const address = document.createElement("p");
        address.className = "cafe-address";
        address.textContent = cafe.address;
        card.appendChild(address);

        if (cafe.cuisine) {
            const cuisine = document.createElement("p");
            cuisine.className = "cafe-cuisine";
            cuisine.textContent = cafe.cuisine.replaceAll(";", ", ");
            card.appendChild(cuisine);
        }

        if (cafe.opening_hours) {
            const hours = document.createElement("p");
            hours.className = "cafe-hours";
            hours.textContent = `🕐 ${cafe.opening_hours}`;
            card.appendChild(hours);
        }

        if (cafe.phone) {
            const phone = document.createElement("a");
            phone.className = "cafe-phone";
            phone.href = `tel:${cafe.phone}`;
            phone.textContent = `☎ ${cafe.phone}`;
            card.appendChild(phone);
        }

        if (cafe.website) {
            const website = document.createElement("a");
            website.className = "cafe-website";
            website.href = cafe.website;
            website.target = "_blank";
            website.rel = "noopener noreferrer";
            website.textContent = "Visit website →";
            card.appendChild(website);
        }

        const saveButton = document.createElement("button");
        saveButton.className = "save-button";
        saveButton.textContent = "♡ Save to my list";
        saveButton.addEventListener("click", function() {
            saveFavourite(cafe, saveButton);
        });
        card.appendChild(saveButton);

        grid.appendChild(card);

    });

}


// Re-render when a filter changes
[filterContact, filterWebsite, filterNamed].forEach(function(box) {
    box.addEventListener("change", displayCafes);
});


// ---- Cafe search, directly from the browser ----

// Turn a city name into coordinates using Nominatim
async function geocodeCity(location) {

    const response = await fetch(
        "https://nominatim.openstreetmap.org/search?" +
        new URLSearchParams({
            q: location,
            format: "jsonv2",
            limit: 1
        })
    );

    if (!response.ok) {
        throw new Error("Geocoding failed.");
    }

    const places = await response.json();

    if (places.length === 0) {
        throw new Error("Location not found.");
    }

    return {
        latitude: parseFloat(places[0].lat),
        longitude: parseFloat(places[0].lon)
    };
}


// Ask Overpass for cafes, trying backup servers and a smaller radius
async function fetchFromOverpass(latitude, longitude) {

    const servers = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter"
    ];

    for (const radius of [15000, 8000]) {

        const query = `
            [out:json][timeout:20];
            (
                node["amenity"="cafe"](around:${radius},${latitude},${longitude});
                way["amenity"="cafe"](around:${radius},${latitude},${longitude});
            );
            out center tags;
        `;

        for (const server of servers) {

            try {

                const response = await fetch(server, {
                    method: "POST",
                    body: new URLSearchParams({ data: query })
                });

                if (!response.ok) {
                    throw new Error("Overpass server error.");
                }

                const data = await response.json();
                const cafes = [];

                data.elements.forEach(function(place) {

                    const tags = place.tags || {};
                    const center = place.center || {};
                    const lat = place.lat ?? center.lat;
                    const lon = place.lon ?? center.lon;

                    if (lat === undefined || lon === undefined) {
                        return;
                    }

                    const address = [
                        tags["addr:housenumber"],
                        tags["addr:street"],
                        tags["addr:suburb"],
                        tags["addr:city"]
                    ].filter(Boolean).join(", ");

                    cafes.push({
                        name: tags.name || "Unnamed Cafe",
                        address: address || "Address unavailable",
                        latitude: lat,
                        longitude: lon,
                        phone: tags.phone || tags["contact:phone"] || null,
                        website: tags.website || tags["contact:website"] || null,
                        opening_hours: tags.opening_hours || null,
                        cuisine: tags.cuisine || null
                    });

                });

                if (cafes.length > 0) {
                    return cafes;
                }

            } catch (error) {
                console.warn("Overpass failed:", server, radius, error);
            }
        }
    }

    return [];
}


// Backup: search Nominatim directly for cafes
async function fetchFromNominatim(location, latitude, longitude) {

    let params;

    if (location !== "near you") {
        params = {
            q: `cafe in ${location}`,
            format: "jsonv2",
            limit: 50,
            addressdetails: 1,
            extratags: 1
        };
    } else {
        params = {
            q: "cafe",
            format: "jsonv2",
            limit: 50,
            addressdetails: 1,
            extratags: 1,
            viewbox:
                `${longitude - 0.15},${latitude + 0.15},` +
                `${longitude + 0.15},${latitude - 0.15}`,
            bounded: 1
        };
    }

    const response = await fetch(
        "https://nominatim.openstreetmap.org/search?" +
        new URLSearchParams(params)
    );

    if (!response.ok) {
        throw new Error("Nominatim search failed.");
    }

    const places = await response.json();

    return places.map(function(place) {

        const extra = place.extratags || {};

        return {
            name: place.name || "Unnamed Cafe",
            address: place.display_name || "Address unavailable",
            latitude: parseFloat(place.lat),
            longitude: parseFloat(place.lon),
            phone: extra.phone || extra["contact:phone"] || null,
            website: extra.website || extra["contact:website"] || null,
            opening_hours: extra.opening_hours || null,
            cuisine: extra.cuisine || null
        };
    });
}


// Read the city or coordinates from the address and search
async function loadResults() {

    const params = new URLSearchParams(window.location.search);
    const location = params.get("location");
    const latitudeParam = params.get("lat");
    const longitudeParam = params.get("lon");

    let latitude;
    let longitude;

    if (latitudeParam && longitudeParam) {
        currentLocation = "near you";
        latitude = parseFloat(latitudeParam);
        longitude = parseFloat(longitudeParam);
    } else if (location) {
        currentLocation = location;
    } else {
        resultsHeading.textContent = "No city chosen yet";
        resultsSubtitle.textContent =
            "Go back home and search for a city first.";
        return;
    }

    resultsHeading.textContent =
        `Finding cafes in ${currentLocation}...`;
    cafeResults.textContent =
        "Searching... this can take a few seconds.";

    try {

        if (latitude === undefined) {
            const coords = await geocodeCity(currentLocation);
            latitude = coords.latitude;
            longitude = coords.longitude;
        }

        map.setView([latitude, longitude], 12);

        allCafes = await fetchFromOverpass(latitude, longitude);

        if (allCafes.length === 0) {
            allCafes = await fetchFromNominatim(
                currentLocation, latitude, longitude
            );
        }

        if (allCafes.length === 0) {
            resultsHeading.textContent = `Cafes in ${currentLocation}`;
            cafeResults.textContent =
                "No cafes found for this location. " +
                "Please try another city.";
            return;
        }

        // Named cafes first, then ones with contact info
        allCafes.sort(function(a, b) {
            const aScore =
                (a.name === "Unnamed Cafe" ? 2 : 0) +
                (!a.phone && !a.website ? 1 : 0);
            const bScore =
                (b.name === "Unnamed Cafe" ? 2 : 0) +
                (!b.phone && !b.website ? 1 : 0);
            return aScore - bScore;
        });

        allCafes = allCafes.slice(0, 100);
        displayCafes();

    } catch (error) {

        resultsHeading.textContent = `Cafes in ${currentLocation}`;
        cafeResults.textContent =
            "Unable to complete your search. Please try again.";

        console.error(error);

    }
}


// Run the search as soon as the page loads
loadResults();