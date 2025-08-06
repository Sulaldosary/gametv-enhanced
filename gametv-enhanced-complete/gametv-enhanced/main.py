import os
import json
import random
import string
import secrets
import uuid
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from flask_socketio import SocketIO, emit, join_room, leave_room, rooms

# Create Flask app
app = Flask(__name__, static_folder='static')

# Configuration
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'your-secret-key-change-in-production')
app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get('SQLALCHEMY_DATABASE_URI', 'sqlite:///gametv.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Enable CORS
CORS(app, origins="*")

# Initialize database
db = SQLAlchemy(app)

# Initialize SocketIO
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

# Game state storage
game_states = {}
player_sessions = {}

# Models
class Room(db.Model):
    __tablename__ = 'rooms'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    room_code = db.Column(db.String(10), unique=True, nullable=False)
    host_token = db.Column(db.String(64), nullable=False)
    max_players = db.Column(db.Integer, default=200, nullable=False)
    drawing_mode = db.Column(db.String(20), default='all', nullable=False)
    rounds = db.Column(db.Integer, default=5, nullable=False)
    round_time = db.Column(db.Integer, default=60, nullable=False)  # seconds
    hints_enabled = db.Column(db.Boolean, default=True, nullable=False)
    custom_words = db.Column(db.Text, nullable=True)  # JSON string
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_active = db.Column(db.Boolean, default=True)
    
    def __init__(self, **kwargs):
        super(Room, self).__init__(**kwargs)
        if not self.room_code:
            self.room_code = self.generate_room_code()
        if not self.host_token:
            self.host_token = secrets.token_urlsafe(32)
    
    @staticmethod
    def generate_room_code():
        """Generate a unique 6-character room code"""
        while True:
            code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
            if not Room.query.filter_by(room_code=code).first():
                return code
    
    def to_dict(self):
        return {
            'id': self.id,
            'room_code': self.room_code,
            'max_players': self.max_players,
            'drawing_mode': self.drawing_mode,
            'rounds': self.rounds,
            'round_time': self.round_time,
            'hints_enabled': self.hints_enabled,
            'custom_words': json.loads(self.custom_words) if self.custom_words else [],
            'created_at': self.created_at.isoformat(),
            'is_active': self.is_active
        }
    
    def to_dict_with_token(self):
        data = self.to_dict()
        data['host_token'] = self.host_token
        return data

class Player(db.Model):
    __tablename__ = 'players'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    room_id = db.Column(db.String(36), db.ForeignKey('rooms.id'), nullable=False)
    name = db.Column(db.String(50), nullable=False)
    session_id = db.Column(db.String(100), nullable=False)
    score = db.Column(db.Integer, default=0, nullable=False)
    is_host = db.Column(db.Boolean, default=False, nullable=False)
    is_drawing = db.Column(db.Boolean, default=False, nullable=False)
    joined_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_connected = db.Column(db.Boolean, default=True, nullable=False)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'score': self.score,
            'is_host': self.is_host,
            'is_drawing': self.is_drawing,
            'is_connected': self.is_connected,
            'joined_at': self.joined_at.isoformat()
        }

# Default word lists
DEFAULT_WORDS = [
    "cat", "dog", "house", "car", "tree", "flower", "sun", "moon", "star", "fish",
    "bird", "apple", "banana", "pizza", "cake", "book", "phone", "computer", "chair", "table",
    "mountain", "ocean", "rainbow", "butterfly", "elephant", "guitar", "piano", "camera", "bicycle", "airplane",
    "ice cream", "hamburger", "sandwich", "coffee", "tea", "chocolate", "cookie", "candy", "balloon", "umbrella"
]

# Create tables
with app.app_context():
    try:
        db.create_all()
        print("✅ Database tables created successfully!")
    except Exception as e:
        print(f"❌ Database error: {e}")

# Initialize game state for a room
def init_game_state(room_code):
    if room_code not in game_states:
        game_states[room_code] = {
            'status': 'waiting',  # waiting, playing, round_end, game_end
            'current_round': 0,
            'total_rounds': 5,
            'current_word': None,
            'current_drawer': None,
            'round_start_time': None,
            'round_time_limit': 60,
            'drawing_data': [],
            'guesses': [],
            'round_winners': [],
            'leaderboard': [],
            'hints_shown': 0,
            'max_hints': 3
        }
    return game_states[room_code]

# API Routes
@app.route('/api/rooms', methods=['POST'])
def create_room():
    try:
        data = request.get_json() or {}
        
        # Room settings
        max_players = int(data.get('max_players', 200))
        drawing_mode = data.get('drawing_mode', 'all')
        rounds = int(data.get('rounds', 5))
        round_time = int(data.get('round_time', 60))
        hints_enabled = data.get('hints_enabled', True)
        custom_words = data.get('custom_words', [])
        
        # Validate
        if max_players < 1 or max_players > 200:
            return jsonify({'error': 'Max players must be between 1 and 200'}), 400
        
        if rounds < 1 or rounds > 20:
            return jsonify({'error': 'Rounds must be between 1 and 20'}), 400
        
        if round_time < 30 or round_time > 300:
            return jsonify({'error': 'Round time must be between 30 and 300 seconds'}), 400
        
        # Create room
        room = Room(
            max_players=max_players,
            drawing_mode=drawing_mode,
            rounds=rounds,
            round_time=round_time,
            hints_enabled=hints_enabled,
            custom_words=json.dumps(custom_words) if custom_words else None
        )
        
        db.session.add(room)
        db.session.commit()
        
        # Initialize game state
        init_game_state(room.room_code)
        game_states[room.room_code]['total_rounds'] = rounds
        game_states[room.room_code]['round_time_limit'] = round_time
        
        print(f"✅ Room created: {room.room_code}")
        
        return jsonify({
            'success': True,
            'room': room.to_dict_with_token()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error creating room: {e}")
        return jsonify({'error': f'Failed to create room: {str(e)}'}), 500

@app.route('/api/rooms/<room_code>', methods=['GET'])
def get_room(room_code):
    try:
        room = Room.query.filter_by(room_code=room_code.upper(), is_active=True).first()
        if not room:
            return jsonify({'error': 'Room not found'}), 404
        
        # Get players
        players = Player.query.filter_by(room_id=room.id, is_connected=True).all()
        
        # Get game state
        game_state = init_game_state(room.room_code)
        
        return jsonify({
            'success': True,
            'room': room.to_dict(),
            'players': [player.to_dict() for player in players],
            'player_count': len(players),
            'game_state': game_state
        }), 200
        
    except Exception as e:
        print(f"❌ Error getting room: {e}")
        return jsonify({'error': 'Failed to get room'}), 500

@app.route('/api/rooms/<room_code>/join', methods=['POST'])
def join_room(room_code):
    try:
        data = request.get_json() or {}
        player_name = data.get('name', 'Anonymous')
        session_id = data.get('session_id', str(uuid.uuid4()))
        
        print(f"🚪 Player '{player_name}' trying to join room: {room_code}")
        
        # Find the room
        room = Room.query.filter_by(room_code=room_code.upper(), is_active=True).first()
        if not room:
            return jsonify({'error': 'Room not found'}), 404
        
        # Check if room is full
        current_players = Player.query.filter_by(room_id=room.id, is_connected=True).count()
        if current_players >= room.max_players:
            return jsonify({'error': 'Room is full'}), 400
        
        # Check if player already exists
        existing_player = Player.query.filter_by(room_id=room.id, session_id=session_id).first()
        if existing_player:
            existing_player.is_connected = True
            existing_player.name = player_name
        else:
            # Create new player
            is_host = current_players == 0  # First player is host
            player = Player(
                room_id=room.id,
                name=player_name,
                session_id=session_id,
                is_host=is_host
            )
            db.session.add(player)
        
        db.session.commit()
        
        # Store session info
        player_sessions[session_id] = {
            'room_code': room.room_code,
            'player_name': player_name,
            'is_host': is_host if not existing_player else existing_player.is_host
        }
        
        print(f"✅ Player joined: {player_name} in room {room.room_code}")
        
        return jsonify({
            'success': True,
            'room': room.to_dict(),
            'player': existing_player.to_dict() if existing_player else player.to_dict(),
            'session_id': session_id
        }), 200
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error joining room: {e}")
        return jsonify({'error': f'Failed to join room: {str(e)}'}), 500

# WebSocket Events
@socketio.on('connect')
def handle_connect():
    print(f"🔌 Client connected: {request.sid}")
    emit('connected', {'status': 'Connected to GameTV'})

@socketio.on('disconnect')
def handle_disconnect():
    print(f"🔌 Client disconnected: {request.sid}")
    
    # Update player status
    for session_id, session_info in player_sessions.items():
        if session_info.get('socket_id') == request.sid:
            room_code = session_info['room_code']
            room = Room.query.filter_by(room_code=room_code).first()
            if room:
                player = Player.query.filter_by(room_id=room.id, session_id=session_id).first()
                if player:
                    player.is_connected = False
                    db.session.commit()
                    
                    # Notify room about player disconnect
                    socketio.emit('player_disconnected', {
                        'player': player.to_dict()
                    }, room=room_code)
            break

@socketio.on('join_room')
def handle_join_room(data):
    room_code = data.get('room_code', '').upper()
    session_id = data.get('session_id')
    
    if not room_code or not session_id:
        emit('error', {'message': 'Missing room code or session ID'})
        return
    
    # Verify player
    if session_id not in player_sessions:
        emit('error', {'message': 'Invalid session'})
        return
    
    # Join socket room
    join_room(room_code)
    player_sessions[session_id]['socket_id'] = request.sid
    
    # Get room and player info
    room = Room.query.filter_by(room_code=room_code).first()
    if room:
        players = Player.query.filter_by(room_id=room.id, is_connected=True).all()
        game_state = init_game_state(room_code)
        
        # Notify everyone about new player
        emit('player_joined', {
            'room': room.to_dict(),
            'players': [p.to_dict() for p in players],
            'player_count': len(players),
            'game_state': game_state
        }, room=room_code)
        
        print(f"✅ Socket joined room: {room_code}")

@socketio.on('drawing_data')
def handle_drawing_data(data):
    room_code = data.get('room_code', '').upper()
    drawing_data = data.get('data')
    
    if room_code in game_states:
        # Store drawing data
        game_states[room_code]['drawing_data'].append(drawing_data)
        
        # Broadcast to all players in room except sender
        emit('drawing_update', {
            'data': drawing_data
        }, room=room_code, include_self=False)

@socketio.on('clear_canvas')
def handle_clear_canvas(data):
    room_code = data.get('room_code', '').upper()
    
    if room_code in game_states:
        # Clear drawing data
        game_states[room_code]['drawing_data'] = []
        
        # Broadcast to all players in room
        emit('canvas_cleared', {}, room=room_code)

@socketio.on('submit_guess')
def handle_submit_guess(data):
    room_code = data.get('room_code', '').upper()
    guess = data.get('guess', '').strip().lower()
    session_id = data.get('session_id')
    
    if not room_code or not guess or not session_id:
        return
    
    if room_code not in game_states:
        return
    
    game_state = game_states[room_code]
    current_word = game_state.get('current_word', '').lower()
    
    # Get player info
    room = Room.query.filter_by(room_code=room_code).first()
    if not room:
        return
    
    player = Player.query.filter_by(room_id=room.id, session_id=session_id).first()
    if not player:
        return
    
    # Check if guess is correct
    is_correct = guess == current_word
    
    # Add guess to game state
    guess_data = {
        'player_name': player.name,
        'guess': data.get('guess', '').strip(),  # Original case
        'is_correct': is_correct,
        'timestamp': datetime.utcnow().isoformat()
    }
    
    game_state['guesses'].append(guess_data)
    
    # If correct and first correct answer
    if is_correct and not any(g['is_correct'] for g in game_state['guesses'][:-1]):
        # Award points
        player.score += 100
        db.session.commit()
        
        # Add to round winners
        game_state['round_winners'].append({
            'player_name': player.name,
            'round': game_state['current_round']
        })
        
        # Notify about correct answer
        emit('correct_answer', {
            'player_name': player.name,
            'word': game_state['current_word'],
            'round': game_state['current_round']
        }, room=room_code)
    
    # Broadcast guess to all players
    emit('new_guess', guess_data, room=room_code)

# Health check
@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'database': 'connected',
        'websocket': 'active',
        'timestamp': datetime.utcnow().isoformat()
    }), 200

# Serve static files
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve(path):
    if path != "" and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    else:
        index_path = os.path.join(app.static_folder, 'index.html')
        if os.path.exists(index_path):
            return send_from_directory(app.static_folder, 'index.html')
        else:
            return "GameTV Enhanced - Backend is running! Frontend files not found.", 200

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    socketio.run(app, host='0.0.0.0', port=port, debug=False)

