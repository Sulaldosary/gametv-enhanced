import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Separator } from '@/components/ui/separator.jsx'
import { 
  Users, 
  Crown, 
  Palette, 
  Eraser, 
  Play, 
  Settings, 
  Trophy,
  MessageCircle,
  Timer,
  Eye,
  Lightbulb
} from 'lucide-react'
import io from 'socket.io-client'
import './App.css'

// Custom colors matching your theme
const THEME_COLORS = {
  darkTeal: '#153C3F',
  cyan: '#00C8E1', 
  lightGray: '#EBEBEB',
  orange: '#FF7F00',
  yellow: '#FFCE00'
}

function App() {
  const [currentView, setCurrentView] = useState('home') // home, room, game
  const [socket, setSocket] = useState(null)
  const [roomData, setRoomData] = useState(null)
  const [playerData, setPlayerData] = useState(null)
  const [gameState, setGameState] = useState(null)
  const [players, setPlayers] = useState([])
  const [guesses, setGuesses] = useState([])
  const [currentGuess, setCurrentGuess] = useState('')
  const [isDrawing, setIsDrawing] = useState(false)
  const [drawingTools, setDrawingTools] = useState({
    tool: 'pen', // pen, eraser
    color: '#000000',
    size: 3
  })

  // Canvas drawing state
  const [canvas, setCanvas] = useState(null)
  const [ctx, setCtx] = useState(null)
  const [isMouseDown, setIsMouseDown] = useState(false)

  // Form states
  const [createRoomForm, setCreateRoomForm] = useState({
    maxPlayers: 8,
    drawingMode: 'all',
    rounds: 5,
    roundTime: 60,
    hintsEnabled: true,
    customWords: ''
  })
  const [joinRoomForm, setJoinRoomForm] = useState({
    name: '',
    roomCode: ''
  })

  // Initialize socket connection
  useEffect(() => {
    const newSocket = io(window.location.origin, {
      transports: ['websocket', 'polling']
    })
    
    setSocket(newSocket)
    
    // Socket event listeners
    newSocket.on('connect', () => {
      console.log('Connected to server')
    })
    
    newSocket.on('player_joined', (data) => {
      setRoomData(data.room)
      setPlayers(data.players)
      setGameState(data.game_state)
    })
    
    newSocket.on('drawing_update', (data) => {
      if (ctx && !isDrawing) {
        drawOnCanvas(data.data)
      }
    })
    
    newSocket.on('canvas_cleared', () => {
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    })
    
    newSocket.on('new_guess', (data) => {
      setGuesses(prev => [...prev, data])
    })
    
    newSocket.on('correct_answer', (data) => {
      // Show winner popup
      alert(`🎉 ${data.player_name} got it right! The word was "${data.word}"`)
    })
    
    return () => newSocket.close()
  }, [])

  // Canvas setup
  useEffect(() => {
    if (currentView === 'game' && canvas) {
      const context = canvas.getContext('2d')
      context.lineCap = 'round'
      context.lineJoin = 'round'
      setCtx(context)
    }
  }, [canvas, currentView])

  // Drawing functions
  const startDrawing = (e) => {
    if (!playerData?.is_drawing && roomData?.drawing_mode === 'host_only' && !playerData?.is_host) {
      return
    }
    
    setIsMouseDown(true)
    setIsDrawing(true)
    
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    ctx.beginPath()
    ctx.moveTo(x, y)
    
    // Send drawing data
    if (socket) {
      socket.emit('drawing_data', {
        room_code: roomData.room_code,
        data: {
          type: 'start',
          x: x,
          y: y,
          tool: drawingTools.tool,
          color: drawingTools.color,
          size: drawingTools.size
        }
      })
    }
  }

  const draw = (e) => {
    if (!isMouseDown || !isDrawing) return
    
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    ctx.globalCompositeOperation = drawingTools.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = drawingTools.color
    ctx.lineWidth = drawingTools.size
    
    ctx.lineTo(x, y)
    ctx.stroke()
    
    // Send drawing data
    if (socket) {
      socket.emit('drawing_data', {
        room_code: roomData.room_code,
        data: {
          type: 'draw',
          x: x,
          y: y,
          tool: drawingTools.tool,
          color: drawingTools.color,
          size: drawingTools.size
        }
      })
    }
  }

  const stopDrawing = () => {
    setIsMouseDown(false)
    setIsDrawing(false)
    
    if (socket) {
      socket.emit('drawing_data', {
        room_code: roomData.room_code,
        data: {
          type: 'end'
        }
      })
    }
  }

  const drawOnCanvas = (data) => {
    if (!ctx) return
    
    ctx.globalCompositeOperation = data.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = data.color
    ctx.lineWidth = data.size
    
    if (data.type === 'start') {
      ctx.beginPath()
      ctx.moveTo(data.x, data.y)
    } else if (data.type === 'draw') {
      ctx.lineTo(data.x, data.y)
      ctx.stroke()
    }
  }

  const clearCanvas = () => {
    if (ctx && socket) {
      socket.emit('clear_canvas', {
        room_code: roomData.room_code
      })
    }
  }

  // API functions
  const createRoom = async () => {
    try {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          max_players: createRoomForm.maxPlayers,
          drawing_mode: createRoomForm.drawingMode,
          rounds: createRoomForm.rounds,
          round_time: createRoomForm.roundTime,
          hints_enabled: createRoomForm.hintsEnabled,
          custom_words: createRoomForm.customWords.split(',').map(w => w.trim()).filter(w => w)
        })
      })
      
      const data = await response.json()
      if (data.success) {
        setRoomData(data.room)
        setCurrentView('room')
        
        // Auto-join as host
        joinRoom(data.room.room_code, 'Host', true)
      }
    } catch (error) {
      console.error('Error creating room:', error)
    }
  }

  const joinRoom = async (roomCode, playerName, isHost = false) => {
    try {
      const sessionId = localStorage.getItem('gametvSessionId') || generateSessionId()
      localStorage.setItem('gametvSessionId', sessionId)
      
      const response = await fetch(`/api/rooms/${roomCode}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: playerName,
          session_id: sessionId
        })
      })
      
      const data = await response.json()
      if (data.success) {
        setRoomData(data.room)
        setPlayerData(data.player)
        setCurrentView('room')
        
        // Join socket room
        if (socket) {
          socket.emit('join_room', {
            room_code: roomCode,
            session_id: sessionId
          })
        }
      } else {
        alert(data.error)
      }
    } catch (error) {
      console.error('Error joining room:', error)
    }
  }

  const submitGuess = () => {
    if (!currentGuess.trim() || !socket) return
    
    const sessionId = localStorage.getItem('gametvSessionId')
    socket.emit('submit_guess', {
      room_code: roomData.room_code,
      guess: currentGuess,
      session_id: sessionId
    })
    
    setCurrentGuess('')
  }

  const generateSessionId = () => {
    return Math.random().toString(36).substring(2) + Date.now().toString(36)
  }

  // Home screen
  if (currentView === 'home') {
    return (
      <div className="min-h-screen p-4" style={{ backgroundColor: THEME_COLORS.darkTeal }}>
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-6xl font-bold text-white mb-4">GameTV</h1>
            <p className="text-xl" style={{ color: THEME_COLORS.lightGray }}>
              Draw, Guess, and Have Fun!
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 gap-8">
            {/* Create Room */}
            <Card className="p-6" style={{ backgroundColor: THEME_COLORS.lightGray }}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2" style={{ color: THEME_COLORS.darkTeal }}>
                  <Crown className="w-6 h-6" />
                  Create Room
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Max Players</label>
                  <Input
                    type="number"
                    min="2"
                    max="200"
                    value={createRoomForm.maxPlayers}
                    onChange={(e) => setCreateRoomForm(prev => ({
                      ...prev,
                      maxPlayers: parseInt(e.target.value)
                    }))}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Drawing Mode</label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={createRoomForm.drawingMode}
                    onChange={(e) => setCreateRoomForm(prev => ({
                      ...prev,
                      drawingMode: e.target.value
                    }))}
                  >
                    <option value="all">Everyone can draw</option>
                    <option value="host_only">Host only</option>
                    <option value="random">Random</option>
                  </select>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Rounds</label>
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      value={createRoomForm.rounds}
                      onChange={(e) => setCreateRoomForm(prev => ({
                        ...prev,
                        rounds: parseInt(e.target.value)
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Time (sec)</label>
                    <Input
                      type="number"
                      min="30"
                      max="300"
                      value={createRoomForm.roundTime}
                      onChange={(e) => setCreateRoomForm(prev => ({
                        ...prev,
                        roundTime: parseInt(e.target.value)
                      }))}
                    />
                  </div>
                </div>
                
                <Button 
                  onClick={createRoom}
                  className="w-full"
                  style={{ backgroundColor: THEME_COLORS.orange }}
                >
                  Create Room
                </Button>
              </CardContent>
            </Card>
            
            {/* Join Room */}
            <Card className="p-6" style={{ backgroundColor: THEME_COLORS.lightGray }}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2" style={{ color: THEME_COLORS.darkTeal }}>
                  <Users className="w-6 h-6" />
                  Join Room
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Your Name</label>
                  <Input
                    value={joinRoomForm.name}
                    onChange={(e) => setJoinRoomForm(prev => ({
                      ...prev,
                      name: e.target.value
                    }))}
                    placeholder="Enter your name"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Room Code</label>
                  <Input
                    value={joinRoomForm.roomCode}
                    onChange={(e) => setJoinRoomForm(prev => ({
                      ...prev,
                      roomCode: e.target.value.toUpperCase()
                    }))}
                    placeholder="Enter room code"
                  />
                </div>
                
                <Button 
                  onClick={() => joinRoom(joinRoomForm.roomCode, joinRoomForm.name)}
                  className="w-full"
                  style={{ backgroundColor: THEME_COLORS.cyan }}
                  disabled={!joinRoomForm.name || !joinRoomForm.roomCode}
                >
                  Join Room
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  // Room/Game screen
  return (
    <div className="min-h-screen" style={{ backgroundColor: THEME_COLORS.cyan }}>
      {/* Header */}
      <div className="p-4 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold">Room: {roomData?.room_code}</h1>
            <Badge variant="secondary" className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              {players.length}/{roomData?.max_players} players
            </Badge>
            <Badge 
              variant={gameState?.status === 'playing' ? 'default' : 'secondary'}
              style={{ backgroundColor: THEME_COLORS.orange }}
            >
              {roomData?.drawing_mode === 'all' ? 'Everyone can draw' : 
               roomData?.drawing_mode === 'host_only' ? 'Host only' : 'Random'}
            </Badge>
            {gameState?.status !== 'playing' && (
              <Badge variant="destructive">Waiting</Badge>
            )}
          </div>
          
          <Button 
            variant="outline" 
            onClick={() => setCurrentView('home')}
            className="text-white border-white hover:bg-white hover:text-black"
          >
            Leave Room
          </Button>
        </div>
      </div>

      <div className="flex h-[calc(100vh-80px)]">
        {/* Main Game Area */}
        <div className="flex-1 p-4">
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Palette className="w-5 h-5" />
                Drawing Canvas
              </CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="flex items-center gap-1">
                  <Eye className="w-4 h-4" />
                  View only
                </Badge>
                {playerData?.is_host && (
                  <Button size="sm" onClick={clearCanvas}>
                    Clear
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="h-[calc(100%-80px)]">
              <canvas
                ref={setCanvas}
                width={800}
                height={500}
                className="w-full h-full border-2 border-cyan-200 rounded-lg bg-white cursor-crosshair"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
              />
              
              {/* Drawing Tools */}
              {(playerData?.is_drawing || (roomData?.drawing_mode === 'all') || 
                (roomData?.drawing_mode === 'host_only' && playerData?.is_host)) && (
                <div className="flex items-center gap-4 mt-4 p-4 bg-gray-100 rounded-lg">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={drawingTools.tool === 'pen' ? 'default' : 'outline'}
                      onClick={() => setDrawingTools(prev => ({ ...prev, tool: 'pen' }))}
                    >
                      <Palette className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant={drawingTools.tool === 'eraser' ? 'default' : 'outline'}
                      onClick={() => setDrawingTools(prev => ({ ...prev, tool: 'eraser' }))}
                    >
                      <Eraser className="w-4 h-4" />
                    </Button>
                  </div>
                  
                  <input
                    type="color"
                    value={drawingTools.color}
                    onChange={(e) => setDrawingTools(prev => ({ ...prev, color: e.target.value }))}
                    className="w-8 h-8 rounded border"
                  />
                  
                  <input
                    type="range"
                    min="1"
                    max="20"
                    value={drawingTools.size}
                    onChange={(e) => setDrawingTools(prev => ({ ...prev, size: parseInt(e.target.value) }))}
                    className="w-20"
                  />
                  <span className="text-sm">{drawingTools.size}px</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="w-80 p-4 space-y-4">
          {/* Host Controls */}
          {playerData?.is_host && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2" style={{ color: THEME_COLORS.orange }}>
                  <Crown className="w-5 h-5" />
                  Host Controls
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium mb-1">Drawing Mode</label>
                    <select className="w-full p-2 border rounded text-sm">
                      <option>Everyone can draw</option>
                      <option>Host only</option>
                      <option>Random</option>
                    </select>
                  </div>
                  <Button size="sm" className="w-full" style={{ backgroundColor: THEME_COLORS.orange }}>
                    <Play className="w-4 h-4 mr-2" />
                    Start Game
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Players List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Players ({players.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {players.map((player, index) => (
                  <div key={player.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                    <div className="flex items-center gap-2">
                      {player.is_host && <Crown className="w-4 h-4 text-yellow-500" />}
                      <span className="font-medium">{player.name}</span>
                    </div>
                    <Badge variant="secondary">{player.score}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Chat/Guesses */}
          <Card className="flex-1">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5" />
                Guesses
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 h-40 overflow-y-auto mb-4">
                {guesses.map((guess, index) => (
                  <div key={index} className={`p-2 rounded text-sm ${
                    guess.is_correct ? 'bg-green-100 text-green-800' : 'bg-gray-50'
                  }`}>
                    <span className="font-medium">{guess.player_name}:</span> {guess.guess}
                    {guess.is_correct && <span className="ml-2">🎉</span>}
                  </div>
                ))}
              </div>
              
              <div className="flex gap-2">
                <Input
                  value={currentGuess}
                  onChange={(e) => setCurrentGuess(e.target.value)}
                  placeholder="Type your guess..."
                  onKeyPress={(e) => e.key === 'Enter' && submitGuess()}
                />
                <Button onClick={submitGuess} size="sm">
                  Send
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default App

