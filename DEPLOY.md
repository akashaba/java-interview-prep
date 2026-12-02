# Hosting on Render

The hosted app has sign-in with GitHub (only the usernames you invite can get in) and keeps everyone's progress, code, tests and videos in a Postgres database, so you can continue on any device.

You need three free accounts: **GitHub**, **Neon** (database) and **Render** (hosting). Plan on about 20 minutes.

## 1. Put the app in its own GitHub repository

Render deploys from a Git repository. This folder holds everything the app needs, including the question data in `generated/` and `vendor/`, so it can be its own repository.

1. On GitHub, create a new **private** repository, for example `java-interview-prep`, with no README.
2. In PowerShell, from this folder:

```powershell
git init -b main
```

```powershell
git add .
```

```powershell
git commit -m "Java interview prep app"
```

```powershell
git remote add origin https://github.com/YOUR-USERNAME/java-interview-prep.git
```

```powershell
git push -u origin main
```

## 2. Create the database (Neon)

1. Sign up at https://neon.tech and create a project (any region close to your Render region).
2. On the project dashboard, click **Connect** and copy the connection string. It looks like `postgresql://user:password@ep-....neon.tech/neondb?sslmode=require`.

The app creates its table on first use. Nothing else to set up.

## 3. Create the Render service

1. Sign up at https://render.com and connect your GitHub account.
2. Click **New > Blueprint**, pick the `java-interview-prep` repository. Render reads `render.yaml`.
3. It asks for the values marked `sync: false`. For now fill in:
   - `DATABASE_URL`: the Neon connection string
   - `ALLOWED_USERS`: your GitHub username (add friends later, comma separated: `you,friend1,friend2`)
   - leave `APP_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `YOUTUBE_API_KEY` empty for a moment
4. Create it. The first build takes around 5 to 10 minutes. When it is live, note its address, for example `https://java-interview-prep.onrender.com`.

Plan: `render.yaml` uses **Free**. Render says no card is needed, though it sometimes asks for one as an anti-fraud check (free services are not charged). Expect two things on Free:

- It sleeps after 15 minutes without visits, so the first visit after a break waits about a minute.
- It has only a small slice of a CPU, so running tests can take tens of seconds and a first code trace a couple of minutes (later views of the same trace are instant). `JAVA_SLOWDOWN=6` stretches the time limits to match.

To make it faster later: in the service's **Settings**, change the instance type to **Starter** (about $7 a month, always on, about five times the CPU), then set `JAVA_SLOWDOWN` to `1` under **Environment**.

## 4. Create the GitHub sign-in app

1. On GitHub go to **Settings > Developer settings > OAuth Apps > New OAuth App**.
2. Fill in:
   - Application name: `Java Interview Prep`
   - Homepage URL: your Render address, e.g. `https://java-interview-prep.onrender.com`
   - Authorization callback URL: the same address followed by `/api/auth/callback`, e.g. `https://java-interview-prep.onrender.com/api/auth/callback`
3. Register it, then click **Generate a new client secret**.
4. In Render, open the service, go to **Environment**, and set:
   - `APP_URL`: your Render address, no trailing slash
   - `GITHUB_CLIENT_ID`: the app's Client ID
   - `GITHUB_CLIENT_SECRET`: the secret you just generated
5. Save. Render redeploys. Open the address and click **Continue with GitHub**.

## 5. Bring your local progress over

1. Run the app locally (`npm run dev`), open the account button at the top right of the question list and choose **Export progress**. This downloads a `.json` file with your solved questions, saved code, custom tests and videos.
2. On the hosted app, open the same menu and choose **Import progress**, then pick that file.

## Inviting people

Add their GitHub usernames to `ALLOWED_USERS` in Render (comma separated) and save. Removing a username locks that person out at once. Each person has their own progress.

Only invite people you trust: the server compiles and runs the Java code they submit. Runs are time-limited and memory-limited, and one runs at a time.

## Updating the hosted app

Change things locally as usual. `npm run dev` refreshes the question data from `../java-solutions` and `../leetcode`. Then commit and push:

```powershell
git add .
```

```powershell
git commit -m "Update"
```

```powershell
git push
```

Render rebuilds and redeploys automatically.

## Settings reference

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public address, used for the GitHub callback |
| `DATABASE_URL` | Postgres connection string. Without it, data goes to `data/user-data.json`, which Render wipes on every deploy |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub OAuth app. Without them sign-in is off and everyone is one local user (fine on your own computer, never on a public host) |
| `ALLOWED_USERS` | GitHub usernames that may sign in |
| `AUTH_SECRET` | Signs the session cookie (Render generates it). Changing it signs everyone out |
| `JAVA_RUN_HEAP`, `MAX_JAVA_JOBS`, `JAVA_TOOL_OPTIONS` | Java memory and concurrency. The defaults suit a 512 MB plan; on 2 GB you can use `JAVA_RUN_HEAP=512m` and `MAX_JAVA_JOBS=2` |
| `JAVA_SLOWDOWN` | Multiplies the compile, run and trace time limits. `6` on Free, `1` on Starter or faster |
| `YOUTUBE_API_KEY` | Optional: "Find one automatically" on the Video tab |

## Try the container on your own computer

With Docker Desktop running:

```powershell
docker build -t java-interview-prep .
```

```powershell
docker run --rm -p 3001:10000 java-interview-prep
```

Then open http://localhost:3001. Without the sign-in variables it runs as a single local user, with data inside the container (lost when it stops).
