require('dotenv').config();
const { Telegraf, Markup } = require('telegraf');
const axios = require('axios');
const express = require('express');

const bot = new Telegraf(process.env.BOT_TOKEN);

const userModels = new Map();
const userLangs = new Map();

const messages = {
    uzb: {
        start: (name) => `Salom ${name}, o'zingiz uchun tilni tanlang!`,
        chooseModel: (name) => `${name}, endi siz o'zingiz uchun MODEL tanlang`,
        modelChosen: "✅ Model tanlandi: ",
    },
    russ: {
        start: (name) => `Привет ${name}, выбери язык для себя!`,
        chooseModel: (name) => `${name}, теперь выберите себе МОДЕЛЬ`,
        modelChosen: "✅ Модель выбрана: ",
    },
    usa: {
        start: (name) => `Hello ${name}, choose a language for yourself!`,
        chooseModel: (name) => `${name}, now choose a MODEL for you`,
        modelChosen: "✅ Model chosen: ",
    }
};

const modelMap = {
    llama4: 'meta-llama/llama-4-scout-17b-16e-instruct',
    llama3: 'meta-llama/llama-4-scout-17b-16e-instruct',
    chatGpt: 'meta-llama/llama-4-scout-17b-16e-instruct',
    deepseek: 'meta-llama/llama-4-scout-17b-16e-instruct'
};

async function sendToGroq(message, model = 'llama-3.1-8b-instant') {
    try {
        const response = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
                model: model,
                messages: [
                    { role: 'system', content: "Siz foydalanuvchiga yordam beradigan yaxshi bot ekansiz. Qisqa va aniq javob bering." },
                    { role: 'user', content: message }
                ],
                max_tokens: 1024,
                temperature: 0.7
            },
            {
                headers: {
                    "Authorization": `Bearer ${process.env.API_KEY}`,
                    "Content-Type": "application/json"
                },
                timeout: 30000
            }
        );
        return response.data.choices[0].message.content.trim();
    } catch (error) {
        if (error.response?.status === 429) {
            return "⚠️ So'rovlar chegarasidan o'tdingiz. Bir daqiqa kuting.";
        }
        return "❌ Texnik xatolik. Keyinroq urinib ko'ring.";
    }
}

// --- Bot handlerlar ---
bot.start((ctx) => {
    const name = ctx.from.first_name;
    ctx.reply(
        `${name}, choose language for you\n\n${messages.uzb.start(name)}\n\n${messages.russ.start(name)}`,
        Markup.inlineKeyboard([
            Markup.button.callback('Uzbek 🇺🇿', 'uzb'),
            Markup.button.callback('Русский 🇷🇺', 'russ'),
            Markup.button.callback('English 🇺🇸', 'usa')
        ])
    );
});

bot.action(['uzb', 'russ', 'usa'], async (ctx) => {
    const lang = ctx.match[0];
    const name = ctx.from.first_name;
    userLangs.set(ctx.from.id, lang);
    ctx.answerCbQuery();
    ctx.reply(
        messages[lang].chooseModel(name),
        Markup.inlineKeyboard([
            Markup.button.callback('llama 4 🦙', 'llama4'),
            Markup.button.callback('llama 3 🐑', 'llama3'),
            Markup.button.callback('ChatGpt 🧠', 'chatGpt'),
            Markup.button.callback('Deepseek 🔍', 'deepseek')
        ])
    );
});

bot.action(['llama4', 'llama3', 'chatGpt', 'deepseek'], (ctx) => {
    const modelKey = ctx.match[0];
    const model = modelMap[modelKey];
    const lang = userLangs.get(ctx.from.id) || 'uzb';
    userModels.set(ctx.from.id, model);
    ctx.answerCbQuery();
    ctx.reply(`${messages[lang].modelChosen}${modelKey}`);
});

bot.on('text', async (ctx) => {
    const lang = userLangs.get(ctx.from.id) || 'uzb';
    const userMessage = ctx.message.text;
    const userModel = userModels.get(ctx.from.id) || 'llama-3.1-8b-instant';
    await ctx.reply('⏳ Javob tayyorlanmoqda...');
    const javob = await sendToGroq(userMessage, userModel);
    await ctx.reply(javob);
});

// --- Express + Webhook ---
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const WEBHOOK_URL = process.env.WEBHOOK_URL; // Render URL

app.get('/', (req, res) => {
    res.send('<h1>🤖 Bot faol ishlamoqda ✅</h1>');
});

// Webhook endpoint
app.use(bot.webhookCallback('/webhook'));

app.listen(PORT, async () => {
    console.log(`🌐 Server ${PORT} portda ishga tushdi`);
    
    // Webhookni o'rnatish
    await bot.telegram.setWebhook(`${WEBHOOK_URL}/webhook`);
    console.log(`✅ Webhook o'rnatildi: ${WEBHOOK_URL}/webhook`);
});