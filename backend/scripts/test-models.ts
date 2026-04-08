import axios from 'axios';
import * as dotenv from 'dotenv';
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
  try {
    const res = await axios.get(url);
    console.log(res.data.models.map((m: any) => m.name));
  } catch (e: any) {
    console.error(e.response?.data || e.message);
  }
}
test();
