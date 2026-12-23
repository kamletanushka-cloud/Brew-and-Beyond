// =====================================
// BREW & BEYOND
// Homepage Search
// =====================================

const searchInput = document.getElementById("location-search");
const searchButton = document.getElementById("search-button");
const nearbyButton = document.getElementById("nearby-button");
const cafeResults = document.getElementById("cafe-results");


// Send the user to the results page for their city
function searchCafes() {

    const location = searchInput.value.trim();

    if (location === "") {
        cafeResults.textContent =
            "Please enter a city or neighbourhood first.";
        searchInput.focus();
        return;
    }

    window.location.href =
        `/results?location=${encodeURIComponent(location)}`;
}


// Search button
searchButton.addEventListener("click", searchCafes);


// Search using Enter key
searchInput.addEventListener("keydown", function(event) {

    if (event.key === "Enter") {
        searchCafes();
    }

});


// Nearby cafe functionality
nearbyButton.addEventListener("click", function() {

    if (!navigator.geolocation) {
        cafeResults.textContent =
            "Your browser does not support location services. " +
            "Please search manually.";
        return;
    }

    cafeResults.textContent = "Requesting your location...";

    navigator.geolocation.getCurrentPosition(

        function(position) {

            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            window.location.href =
                `/results?lat=${latitude}&lon=${longitude}`;

        },

        function() {

            cafeResults.textContent =
                "Location access denied. Please search manually.";

        }

    );

});