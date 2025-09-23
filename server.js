// server.js
require('dotenv').config(); // safe for local dev only; won't be used on Render if you set env vars there
const express = require('express');
const axios = require('axios');

const app = express();

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const PROXY_API_KEY = process.env.PROXY_API_KEY; // optional protection
const PORT = process.env.PORT || 3000;

// Simple API key check (optional). If you set PROXY_API_KEY in Render, provide it in requests.
if (PROXY_API_KEY) {
  app.use((req, res, next) => {
    const header = (req.headers['authorization'] || req.headers['x-api-key'] || '').replace(/^Bearer\s+/i, '');
    if (!header || header !== PROXY_API_KEY) {
      return res.status(401).send('Unauthorized');
    }
    next();
  });
}

// basic validation for Twilio Recording SID (starts with "RE")
function isValidRecordingSid(sid) {
  return /^RE[a-f0-9]{32}$/i.test(sid);
}

app.get('/recording/:sid', async (req, res) => {
  try {
    const recordingSid = req.params.sid;
    if (!isValidRecordingSid(recordingSid)) {
      return res.status(400).send('Invalid recording SID format');
    }

    // Twilio supports requesting MP3 by appending ".mp3" to the Recording resource URL
    const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Recordings/${recordingSid}.mp3`;

    const audioResp = await axios.get(url, {
      auth: { username: TWILIO_ACCOUNT_SID, password: TWILIO_AUTH_TOKEN },
      responseType: 'stream'
    });

    if (audioResp.headers['content-type']) res.set('Content-Type', audioResp.headers['content-type']);
    if (audioResp.headers['content-length']) res.set('Content-Length', audioResp.headers['content-length']);

    // allow simple browser testing (narrow-or-remove in production)
    res.set('Access-Control-Allow-Origin', '*');

    audioResp.data.pipe(res);
    audioResp.data.on('error', (err) => {
      console.error('Stream error', err);
      if (!res.headersSent) res.status(500).end('Stream error');
    });

  } catch (err) {
    console.error('Fetch error:', err.response?.status, err.response?.data || err.message);
    const status = err.response?.status || 500;
    res.status(status).send(`Error fetching recording (${status})`);
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
