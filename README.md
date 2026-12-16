# Crux

[Open Crux](https://jaydenkim25.github.io/Crux/) to search DuckDuckGo or enter an HTTP or HTTPS address. Each tab keeps its own browsing session and history. Open the gear menu on a page to switch between Scramjet and Ultraviolet.

Crux uses the same hosted browser as [trbos](https://trbos.github.io/#/browser). Searches and destinations go through that service. The ↗ button opens the current address directly outside Crux.

GitHub Pages serves the interface. The browser engine, service workers and network relay run on a separate origin. Crux reads the current runtime from WordBuilder’s public browser configuration and verifies the frame and origin before sending an address. The backend allows the production Pages origin. Local previews and forks require a separately configured test backend.
