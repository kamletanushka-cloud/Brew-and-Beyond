// =====================================
// BREW & BEYOND
// Favourites Page
// =====================================

const favouritesList = document.getElementById("favourites-list");
const favouritesHeading =
    document.getElementById("favourites-heading");


// Load saved favourites, grouped by list name
async function loadFavourites() {

    try {

        const response = await fetch("/api/favourites");
        const cafes = await response.json();

        favouritesList.innerHTML = "";

        if (cafes.length === 0) {
            favouritesList.textContent =
                "You haven't saved any cafes yet. " +
                "Search for a city and tap ♡ on a cafe you love.";
            return;
        }

        // Group cafes by their list, e.g. "Tanushka's favourites"
        const lists = {};

        cafes.forEach(function(cafe) {
            const listName = cafe.list_name || "My favourites";

            if (!lists[listName]) {
                lists[listName] = [];
            }

            lists[listName].push(cafe);
        });

        const listNames = Object.keys(lists);

        // If there is one list, make it the page heading
        if (listNames.length === 1) {
            favouritesHeading.textContent = listNames[0];
        }

        listNames.forEach(function(listName) {

            if (listNames.length > 1) {
                const heading = document.createElement("h3");
                heading.className = "list-heading";
                heading.textContent = listName;
                favouritesList.appendChild(heading);
            }

            const grid = document.createElement("div");
            grid.className = "cafe-grid";
            favouritesList.appendChild(grid);

            lists[listName].forEach(function(cafe) {

                const card = document.createElement("article");
                card.className = "cafe-card";

                const name = document.createElement("h3");
                name.textContent = cafe.cafe_name;
                card.appendChild(name);

                const address = document.createElement("p");
                address.className = "cafe-address";
                address.textContent =
                    cafe.address || "Address unavailable";
                card.appendChild(address);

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

                const removeButton = document.createElement("button");
                removeButton.className = "remove-button";
                removeButton.textContent = "Remove from list";
                removeButton.addEventListener("click", function() {
                    removeFavourite(cafe.id);
                });
                card.appendChild(removeButton);

                grid.appendChild(card);

            });

        });

    } catch (error) {

        favouritesList.textContent =
            "Unable to load favourites. Please try again.";

        console.error(error);
    }
}


// Remove a favourite
async function removeFavourite(id) {

    const response = await fetch(`/api/favourites/${id}`, {
        method: "DELETE"
    });

    if (response.ok) {
        loadFavourites();
    } else {
        alert("Unable to remove this cafe.");
    }
}


// Load favourites when page opens
loadFavourites();