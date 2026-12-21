# 📚 AI Study Buddy

**Your personal AI-powered learning companion.**

AI Study Buddy is a full-stack learning platform designed to make studying smarter, easier, and more interactive. It uses AI to help students understand concepts, summarize lengthy study materials, and test their knowledge through interactive quizzes.

## ✨ Features

### 🤖 AI Study Assistant
- Ask questions and get AI-powered explanations.
- Get help understanding difficult concepts.
- Interactive chat interface for a more natural learning experience.

### 📝 AI Notes Summarizer
- Turn lengthy study notes into concise summaries.
- Extract important concepts and key information.
- Make revision faster and more efficient.

### 🧠 AI Quiz Generator
- Generate quizzes from your study material.
- Choose the number of questions and difficulty level.
- Test your knowledge with interactive questions.
- Review your answers and see your results.

### 📊 Student Dashboard
- A centralized dashboard for your learning activities.
- Clean, intuitive interface.
- Designed to make studying more organized.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend UI |
| TypeScript | Type-safe development |
| Vite | Frontend tooling |
| Node.js | Backend runtime |
| Express.js | Backend API |
| Groq API | AI-powered responses |
| CSS | Styling and responsive UI |

## 📁 Project Structure

```text
ai-study-buddy/
│
├── public/
│
├── src/
│   ├── components/
│   │   ├── chat/
│   │   ├── dashboard/
│   │   ├── quiz/
│   │   ├── summarizer/
│   │   ├── layout/
│   │   └── ui/
│   │
│   ├── App.tsx
│   └── ...
│
├── server/
│   ├── src/
│   │   ├── config.ts
│   │   ├── groqClient.ts
│   │   ├── index.ts
│   │   ├── rateLimiter.ts
│   │   └── validation.ts
│   │
│   └── .env.example
│
├── package.json
└── README.md
```

## ⚙️ Getting Started

Follow these steps to run the project locally.

### 1. Clone the repository

```bash
git clone https://github.com/niceadi69/ai-study-buddy.git
cd ai-study-buddy
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd server
npm install
cd ..
```

### 4. Configure environment variables

Create a `.env` file inside the `server` directory.

Use the provided `.env.example` as a reference.

```env
GROQ_API_KEY=your_groq_api_key
PORT=3001
```

Add any other variables required by your `.env.example`.

Get your API key from [Groq Console](https://console.groq.com/).

**Important:** Never share or upload your actual API key. Keep it in your local `.env` file.

### 5. Start the backend

```bash
cd server
npm run dev
```

### 6. Start the frontend

Open another terminal in the project root:

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

## 🔐 Security

- API keys are stored in backend environment variables.
- AI requests are handled through the backend.
- Input validation and rate limiting help protect API endpoints.
- Actual environment files are excluded from version control.

## 🚧 Future Improvements

- [ ] User authentication and personal accounts
- [ ] Database integration for saving notes, chats, and quizzes
- [ ] Persistent study history
- [ ] PDF upload and summarization
- [ ] Personalized learning recommendations
- [ ] Deployment and public access

## 🎯 Project Goal

The goal of AI Study Buddy is to explore how generative AI can improve everyday learning by bringing tutoring, summarization, and knowledge assessment together in one platform.

## 👨‍💻 Built With

Built as a full-stack AI project to explore modern web development, backend integration, and practical applications of generative AI.

---

⭐ If you find this project interesting, consider giving it a star!

**Made with ❤️ and AI.**
