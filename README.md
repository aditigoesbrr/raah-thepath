# RAAH — The Path

RAAH is a privacy-first safety and support web application designed to help people in India find guidance, locate support centres, and create actionable plans during difficult situations.

## Features

- **Emergency Help** — Quick access to emergency and support helplines.
- **Action Roadmap** — A structured five-part action plan.
- **Support Centres** — Browse resources by city and category.
- **Personal Checklist** — Track important next steps.
- **Local Resources** — Access bundled support information without Supabase.
- **AI Assistance** — Optional Gemini-powered roadmaps through Supabase.
- **Zero Build Setup** — Built with HTML, CSS and JavaScript.

## Safety Disclaimer

RAAH provides general guidance and does not replace professional medical or legal advice.

For assistance in India:

| Helpline | Number |
|---|---|
| Emergency Services | 112 |
| Women Helpline | 181 |
| Child Helpline | 1098 |

See the [Government of India helpline directory](https://www.india.gov.in/directory/helpline) for more information.

## Project Structure

```text
raah/
├── index.html
├── styles.css
├── app.js
├── config.js
├── data/
│   ├── resources.json
│   └── documents/
│       └── official-guides.json
├── scripts/
│   └── seed.mjs
└── supabase/
    ├── migrations/
    │   └── 001_create_tables.sql
    └── functions/
        ├── roadmap/
        │   └── index.ts
        └── match/
            └── index.ts
```

## Run Locally

### Requirements

- Python
- A modern browser

Open PowerShell in the project folder and run

```powershell
python -m http.server 8080
```

Open

http://localhost:8080

Press Ctrl+C to stop the server.

## Supabase Backend

The backend is optional for using bundled resources.

### Database Setup

1. Create a project at [Supabase](https://supabase.com).
2. Run `supabase/migrations/001_create_tables.sql` in the Supabase SQL Editor.
3. Use the included seed script to populate the resource directory.
4. Deploy the `roadmap` and `match` Edge Functions to your project.
5. Configure the frontend connection in `config.js` or under **My Plan → Supabase Backend Connection**.

### Seed Resources

The seed script requires Node.js 20.6 or newer and the project values specified in `.env.example`.

From the project root, run

```powershell
node --env-file=.env scripts/seed.mjs
```

The roadmap function requires Gemini provider configuration.

## Deployment

RAAH can be hosted as a static website using services such as:

- GitHub Pages
- Netlify
- Vercel
- Render Static Sites

Publish the frontend files and the `data` directory.

Configure Supabase separately if you want live matching and AI-assisted roadmaps.

## Privacy and Data

- Local resource data is bundled with the app.
- Resource records include source links and verification dates.
- Live features communicate with configured backend services.
- Check support centre availability directly when possible.
- Keep local environment files out of the repository.

## Project Repository

[RAAH — THE PATH](https://github.com/Astro-coder07/RAAH--THE-PATH-)

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Submit a pull request.

## About

RAAH — The Path aims to make safety information and support resources easier to find when people need them most.
