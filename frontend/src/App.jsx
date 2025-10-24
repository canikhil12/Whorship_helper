import axios from 'axios';
import { useEffect, useRef, useState } from 'react';

const API_BASE = 'http://localhost:8000';

export default function LyricFollowerApp() {
  const [songs, setSongs] = useState([]);
  const [selectedSong, setSelectedSong] = useState('');
  const [paragraphs, setParagraphs] = useState([]);
  const [currentParagraphIndex, setCurrentParagraphIndex] = useState(0);
  const [rawTranscript, setRawTranscript] = useState('');
  const [matchedParagraphText, setMatchedParagraphText] = useState('');
  const [autoFollow, setAutoFollow] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Select a song to begin.');

  const socketRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    axios.get(`${API_BASE}/songs`)
      .then(res => setSongs(res.data.songs))
      .catch(() => setStatusMessage('Error fetching songs.'));
  }, []);

  const handleSongSelect = async (e) => {
    const song = e.target.value;
    if (!song) return;

    setSelectedSong(song);
    setStatusMessage('Loading lyrics...');
    setRawTranscript('');
    setMatchedParagraphText('');
    setCurrentParagraphIndex(0);

    try {
      await axios.post(`${API_BASE}/songs/select?song_name=${song}`);
      const res = await axios.get(`${API_BASE}/lyrics/${song}.txt`);
      const paras = res.data.split(/\n\s*\n/).map(p => p.trim()).filter(p => p);
      setParagraphs(paras);
      setStatusMessage(`Ready to sing '${song}'.`);
    } catch (err) {
      setStatusMessage('Error loading song.');
    }
  };

  const startSinging = async () => {
    if (!selectedSong) return setStatusMessage('Please select a song first.');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      const socket = new WebSocket(`ws://localhost:8000/ws/transcribe`);
      socketRef.current = socket;

      socket.onopen = () => {
        mediaRecorder.start(1000);
        setIsRecording(true);
        setStatusMessage('Recording started.');
      };

      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.error) {
          setStatusMessage(`Server Error: ${data.error}`);
          stopSinging();
          return;
        }

        setRawTranscript(data.raw_transcript || '');
        setMatchedParagraphText(data.paragraph_text || '');

        if (data.paragraph_index !== undefined && autoFollow) {
          setCurrentParagraphIndex(data.paragraph_index);
        }
      };

      socket.onclose = () => {
        setIsRecording(false);
        setStatusMessage('Disconnected from server.');
      };

      mediaRecorder.ondataavailable = (e) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(reader.result);
          }
        };
        reader.readAsArrayBuffer(e.data);
      };

    } catch (err) {
      setStatusMessage('Microphone error. Check permissions.');
      console.error(err);
    }
  };

  const stopSinging = () => {
    if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    if (socketRef.current) socketRef.current.close();

    setIsRecording(false);
    setStatusMessage('Recording stopped.');
  };

  const handleManualChange = (e) => {
    const idx = parseInt(e.target.value);
    setCurrentParagraphIndex(idx);
    setAutoFollow(false);
  };

  return (
    <div className="h-screen  bg-zinc-900 text-white font-sans whitespace-pre-line">
      <h1 className="text-4xl text-center font-bold text-blue-400 mb-6">🎤 Lyric Follower</h1>

      <div className="h-screen w-screen full mx-auto bg-zinc-800 p-6 rounded-xl shadow-lg">
        <div className="flex justify-between mb-6">
          <select
            value={selectedSong}
            onChange={handleSongSelect}
            disabled={isRecording}
            className="bg-white text-black px-4 py-2 rounded"
          >
            <option value="">-- Select Song --</option>
            {songs.map(song => (
              <option key={song} value={song}>{song}</option>
            ))}
          </select>

          <div className="flex items-center space-x-4">
            <label className="text-sm">
              <input
                type="checkbox"
                checked={autoFollow}
                onChange={() => setAutoFollow(!autoFollow)}
                disabled={isRecording}
              /> Auto-Follow
            </label>

            {!isRecording ? (
              <button
                onClick={startSinging}
                disabled={!selectedSong}
                className={`px-4 py-2 font-semibold rounded ${selectedSong ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-600 cursor-not-allowed'}`}
              >
                ▶️ Start
              </button>
            ) : (
              <button
                onClick={stopSinging}
                className="px-4 py-2 font-semibold rounded bg-red-600 hover:bg-red-700"
              >
                ⏹ Stop
              </button>
            )}
          </div>
        </div>

        <p className="text-yellow-400 text-sm mb-4 text-center">{statusMessage}</p>

        {paragraphs.length > 0 && (
      <div className="flex items-center gap-3 mt-4">
  <span className="text-white text-sm">Select Paragraph:</span>
  {paragraphs.map((_, index) => (
    <button
      key={index}
      onClick={() => setCurrentParagraphIndex(index)}
      className={`w-8 h-8 flex items-center justify-center rounded-md text-sm font-bold transition-all duration-300 border-2 
        ${currentParagraphIndex === index
          ? 'border-[#00FFC6] text-[#00FFC6] bg-black shadow-[0_0_6px_#00FFC6]'
          : 'border-zinc-600 text-white bg-zinc-800 hover:border-[#00FFC6] hover:shadow-[0_0_6px_#00FFC6]'}`}
    >
      {index + 1}
    </button>
  ))}
</div>
        )}
<br></br>
       <div className="p-8 rounded-2xl text-5xl font-bold tracking-wide text-center text-[#00FFC6] bg-black/60 shadow-[0_0_30px_#00FFC6] min-h-[200px] flex items-center justify-center transition-all duration-300">
  {
    paragraphs[currentParagraphIndex]
      ? paragraphs[currentParagraphIndex]
      : <p className="text-gray-500 text-xl italic">Please select a song.</p>
  }
</div>

        <div className="mt-6 pt-4 border-t border-zinc-600">
          <h2 className="text-md font-bold mb-2 text-zinc-300">🗣 Raw Transcript:</h2>
          <p className="italic text-yellow-300">{rawTranscript || 'Awaiting audio...'}</p>
        </div>
      </div>
    </div>
  );
}
