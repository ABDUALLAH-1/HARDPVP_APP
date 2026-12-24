# Node.js backend with a Rust desktop app

The desktop app is Tauri 2 (Rust), and a reader would expect a Rust backend too. The chosen host, Awtad, runs only Node.js, and the current plan gives 200 MB of memory and half a CPU core. The backend is therefore a single small Node.js process, and voice media cannot run there: LiveKit runs elsewhere and the backend only issues its access tokens.
