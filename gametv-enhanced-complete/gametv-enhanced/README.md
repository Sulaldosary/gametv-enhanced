# GameTV Enhanced - Complete Gartic.tv Clone

A fully-featured drawing and guessing game with real-time multiplayer support, exactly like Gartic.tv.

## 🎮 Features

### ✅ Complete Game Functionality
- **Real-time Drawing Canvas** with pen/eraser tools and color selection
- **Mobile-Friendly Interface** for players to submit guesses
- **Live Player Tracking** with real-time player count updates
- **Game Rounds System** with scoring and winner detection
- **Host Controls** for game management
- **Leaderboard** and winner announcements
- **WebSocket Support** for real-time communication

### 🎨 Drawing Features
- Interactive drawing canvas with smooth drawing
- Pen and eraser tools with adjustable sizes
- Color picker for drawing
- Clear canvas functionality
- Real-time drawing synchronization across all players

### 📱 Mobile Experience
- Optimized for phone users to submit text answers
- Real-time guess submission and display
- Live chat/guess feed
- Touch-friendly interface

### 👑 Host Controls
- Drawing mode selection (Everyone, Host Only, Random)
- Start/stop game functionality
- Round management
- Player management

### ⚙️ Admin Settings
- Customizable number of rounds (1-20)
- Adjustable round time (30-300 seconds)
- Hints system toggle
- Custom word lists
- Player limit settings (up to 200 players)

### 🏆 Game Flow
- Round-based gameplay
- Real-time scoring system
- Winner detection and announcements
- Leaderboard display
- Next round progression

## 🚀 Deployment

### Environment Variables
```
SECRET_KEY=your-secret-key-change-in-production
SQLALCHEMY_DATABASE_URI=sqlite:///gametv.db
CORS_ORIGINS=*
FLASK_ENV=production
```

### Railway Deployment
1. Create new GitHub repository
2. Upload this code
3. Create new Railway service from GitHub repo
4. Add environment variables
5. Deploy automatically

### Local Development
```bash
# Backend
pip install -r requirements.txt
python main.py

# Frontend (in separate terminal)
cd frontend
pnpm install
pnpm run dev
```

## 🎯 Game Modes

### Everyone Can Draw
- All players can draw on the canvas
- Turn-based or free-for-all drawing

### Host Only
- Only the room host can draw
- Other players guess what the host is drawing

### Random
- Randomly select who draws next
- Fair rotation among all players

## 📊 Technical Architecture

### Backend (Flask + SocketIO)
- Real-time WebSocket communication
- SQLite database for persistence
- Player session management
- Game state synchronization
- Drawing data broadcasting

### Frontend (React + Socket.io)
- Modern React interface
- Real-time canvas drawing
- Mobile-responsive design
- WebSocket client integration
- Custom color theme

## 🎨 Custom Theme
- Dark Teal (#153C3F) - Background
- Cyan (#00C8E1) - Accents and highlights
- Light Gray (#EBEBEB) - Cards and text areas
- Orange (#FF7F00) - Buttons and CTAs
- Yellow (#FFCE00) - Logo highlights

## 🔧 API Endpoints

- `POST /api/rooms` - Create new room
- `GET /api/rooms/<code>` - Get room details
- `POST /api/rooms/<code>/join` - Join room
- `GET /api/health` - Health check

## 🌐 WebSocket Events

### Client → Server
- `join_room` - Join game room
- `drawing_data` - Send drawing data
- `clear_canvas` - Clear drawing canvas
- `submit_guess` - Submit answer guess

### Server → Client
- `player_joined` - New player joined
- `drawing_update` - Real-time drawing data
- `canvas_cleared` - Canvas was cleared
- `new_guess` - New guess submitted
- `correct_answer` - Correct answer found

## 🎮 How to Play

1. **Create or Join Room**
   - Host creates room with custom settings
   - Players join using room code

2. **Game Setup**
   - Host configures drawing mode, rounds, time
   - Players see live player count

3. **Drawing Phase**
   - Designated player draws on canvas
   - Other players submit guesses via text

4. **Guessing Phase**
   - Real-time guess display
   - First correct answer wins the round
   - Points awarded to winner

5. **Round End**
   - Winner announcement
   - Leaderboard update
   - Next round begins

## 🏁 Game End
- Final leaderboard display
- Overall winner announcement
- Option to play again

This is a complete, production-ready Gartic.tv clone with all the features you requested!

