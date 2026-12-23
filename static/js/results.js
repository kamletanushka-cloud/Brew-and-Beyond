// =====================================
// BREW & BEYOND
// Results Page: Map, Cards, Filters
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


// Read the city or coordinates from the address and search
async function loadResults() {

    const params = new URLSearchParams(window.location.search);
    const location = params.get("location");
    const latitude = params.get("lat");
    const longitude = params.get("lon");

    let searchUrl;

    if (latitude && longitude) {
        currentLocation = "near you";
        searchUrl = `/api/cafes?lat=${latitude}&lon=${longitude}`;
    } else if (location) {
        currentLocation = location;
        searchUrl =
            `/api/cafes?location=${encodeURIComponent(location)}`;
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

        const response = await fetch(searchUrl);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Something went wrong.");
        }

        allCafes = data.cafes;
        currentLocation = data.location;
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