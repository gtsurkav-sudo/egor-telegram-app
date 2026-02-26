const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

const app = document.getElementById("app");
const menu = document.getElementById("menu");
const menuBtn = document.getElementById("menu-btn");
const sendBtn = document.getElementById("send-btn");
const voiceBtn = document.getElementById("voice-btn");
const input = document.getElementById("input-text");
const speechBody = document.getElementById("speech-body");

let mediaRecorder;
let audioChunks = [];
let isRecording = false;

if (tg) {
  tg.ready();
  tg.expand();
}

// Voice Recording Setup
voiceBtn.addEventListener("click", async () => {
  if (isRecording) {
    mediaRecorder.stop();
    isRecording = false;
    voiceBtn.classList.remove("recording");
  } else {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
        sendAudioMessage(audioBlob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      isRecording = true;
      voiceBtn.classList.add("recording");
      if (speechBody) {
        speechBody.textContent = "🎙 Слушаю...";
      }
    } catch (err) {
      if (speechBody) {
        speechBody.textContent = "❌ Ошибка микрофона";
      }
    }
  }
});

function sendAudioMessage(audioBlob) {
  const reader = new FileReader();
  reader.onload = () => {
    const base64Audio = reader.result.split(",")[1];
    if (tg) {
      tg.sendData(
        JSON.stringify({
          type: "voice",
          audioBase64: base64Audio,
          mimeType: "audio/webm",
        })
      );
    }
    if (speechBody) {
      speechBody.textContent = "📤 Отправляю...";
    }
  };
  reader.readAsDataURL(audioBlob);
}

// Menu
menuBtn.addEventListener("click", () => {
  menu.classList.toggle("open");
});

menu.addEventListener("click", (event) => {
  if (event.target === menu) {
    menu.classList.remove("open");
  }
});

menu.querySelectorAll("button[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.getAttribute("data-action");
    menu.classList.remove("open");
    if (speechBody) {
      speechBody.textContent = `Команда отправлена: ${action}`;
    }
    if (tg) {
      tg.sendData(JSON.stringify({ type: "command", action }));
    }
  });
});

// Text Message
sendBtn.addEventListener("click", () => {
  const text = input.value.trim();
  if (!text) {
    return;
  }
  if (tg) {
    tg.sendData(JSON.stringify({ type: "message", text }));
  }
  input.value = "";
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendBtn.click();
  }
});

// WebSocket для получения голосовых ответов от агента
const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
const wsUrl = `${wsProtocol}//localhost:8000/ws/telegram-voice`; // обновить на реальный домен

let ws;
function connectWebSocket() {
  ws = new WebSocket(wsUrl);
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "text" && speechBody) {
        speechBody.textContent = data.content;
      } else if (data.type === "voice" && data.audioBase64) {
        playAudioResponse(data.audioBase64);
      }
    } catch (err) {
      console.error("WebSocket parse error:", err);
    }
  };
  ws.onerror = () => {
    if (speechBody) speechBody.textContent = "⚠ Потеря соединения";
  };
}

function playAudioResponse(base64Audio) {
  try {
    const audioBlob = base64ToBlob(base64Audio, "audio/webm");
    const url = URL.createObjectURL(audioBlob);
    const audio = new Audio();
    audio.src = url;
    audio.play();
  } catch (err) {
    console.error("Audio play error:", err);
  }
}

function base64ToBlob(base64, mimeType) {
  const bstr = atob(base64);
  const n = bstr.length;
  const u8arr = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    u8arr[i] = bstr.charCodeAt(i);
  }
  return new Blob([u8arr], { type: mimeType });
}

connectWebSocket();
