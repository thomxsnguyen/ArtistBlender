# ArtistBlender 🎵

Ever wanted to shuffle songs from multiple artists at once? Spotify lets you shuffle one artist's tracks, but if you want to mix several artists together, you're stuck manually creating a playlist. This app fixes that. Just pick your artists, hit blend, and you're good to go.

## Prerequisites

- Python 3.x
- Node.js and npm
- Spotify Developer Account (for API credentials)

## Setup

### Run with Docker (no local Python or Node setup)

1. Install and open Docker Desktop.
2. From the project directory, run `cp .env.example .env` and fill in your
   Spotify app's Client ID and Client Secret in `.env`.
3. In your Spotify app settings, register the redirect URI
   `http://127.0.0.1:8000/callback`.
4. Run `docker compose up --build`.
5. Open http://127.0.0.1:5173.

Keep the command running while using the app. Press Ctrl+C to stop, or run
`docker compose down` in another terminal. After changing source files, restart
with `docker compose up --build`.

Docker installs the backend dependencies inside its image; you do not need to
activate a virtual environment or run pip locally. Ports 5173 and 8000 must be
available, so stop any existing local app servers first.

### Local setup

1. **Clone the repository:**

   ```bash
   git clone <repository-url>
   cd ArtistBlender
   ```

2. **Create a Python virtual environment:**

   ```bash
   python -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   ```

3. **Install Python dependencies:**

   ```bash
   pip install -r requirements.txt
   ```

4. **Configure Spotify API credentials:**
   - Create a Spotify App at https://developer.spotify.com/dashboard
   - Update `config.py` with your Client ID and Client Secret

## How to Run

### Quick Start (Recommended)

Run both the backend and frontend with a single command:

```bash
./start-dev.sh
```

This will:

- Start the Flask backend on `http://localhost:5000`
- Automatically install React dependencies if needed
- Start the React frontend on `http://localhost:5173`

**To stop:** Press `Ctrl+C`

If you get a permission error, make the script executable first:

```bash
chmod +x start-dev.sh
./start-dev.sh
```

### Manual Start

If you prefer to run the servers separately:

**Terminal 1 - Flask Backend:**

```bash
source .venv/bin/activate
python app.py
```

**Terminal 2 - React Frontend:**

```bash
cd artistblender-react
npm install  # First time only
npm run dev
```

## Usage

1. Open your browser to `http://localhost:5173`
2. Search for and select multiple artists
3. Click "Blend & Play" to start shuffling songs from all selected artists
4. Enjoy your blended playlist!
