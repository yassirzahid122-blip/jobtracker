# JobTracker

[![Tests](https://github.com/yassirzahid122-blip/jobtracker/actions/workflows/ci.yml/badge.svg)](https://github.com/yassirzahid122-blip/jobtracker/actions/workflows/ci.yml)

A full-stack web app to track job applications: where you applied, what stage you're at, when to follow up, and how your search is going overall.

Built with **Java 21, Spring Boot 4, Spring Security, Spring Data JPA, MySQL and Flyway**, with a vanilla JavaScript frontend styled after shadcn/ui.

**[▶ Try the live demo](https://yassirzahid122-blip.github.io/jobtracker/)**: one click, no sign-up, sample data only ([how it works](#live-demo)).

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **Accounts.** Register and sign in. Each user only sees their own applications (session login with CSRF protection and BCrypt-hashed passwords).
- **Full application tracking.** Company, job title, location, link, status, notes, recruiter contact, interview date and follow-up date.
- **Safe links.** Only `http(s)` job links are accepted and displayed, so a `javascript:` URL can never run.
- **Seven statuses.** Applied, Interview, Offer, Accepted, Rejected, No response and Withdrawn.
- **Follow-up reminders.** A follow-up date is set automatically 7 days after you apply. Overdue follow-ups are highlighted, counted in the sidebar and listed on the "Follow-ups due" card, which filters the table to them.
- **Status timeline.** Every status change is recorded, so you can see how each application progressed.
- **Insights.** An activity chart of applications sent (last 3 months, 30 days or 7 days, with a hover tooltip), a status breakdown, and response, interview and offer rates. Drawn in plain SVG and CSS, no chart library.
- **Table tools.** Search, filter by status, sortable columns and pagination.
- **CSV export.** Download everything to open in Excel or Google Sheets.
- **REST API docs.** Interactive Swagger UI at `/swagger-ui.html`.
- **Demo mode.** One click gives each visitor a private sandbox with sample data, no sign-up (see below).
- **Light and dark mode.** A switch in the header; the choice is remembered, and until you pick one the app follows your system setting.
- **Brute-force protection.** Sign-in, sign-up and demo requests are limited to 10 per minute per IP address.

| Applications | Details and timeline |
|---|---|
| ![Applications](docs/screenshots/applications.png) | ![Details](docs/screenshots/details.png) |

**Insights:** applications sent over time, status breakdown, and response, interview and offer rates.

![Insights](docs/screenshots/insights.png)

**Dark mode:**

![Dashboard in dark mode](docs/screenshots/dark-dashboard.png)

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot 4.2 (Web MVC, Data JPA, Validation, Security) |
| Database | MySQL 8, with schema migrations managed by Flyway |
| Frontend | HTML, CSS, vanilla JavaScript (no frameworks), in the shadcn/ui look (dashboard-01 layout, Violet Bloom theme, Plus Jakarta Sans, Lucide icons) |
| API docs | springdoc-openapi (Swagger UI) |
| Tests | JUnit 5, Mockito, Spring MockMvc, H2 in-memory database, Testcontainers (MySQL) |
| DevOps | Docker, Docker Compose |

## Architecture

```
src/main/java/com/yassir/jobtracker
├── config/        SecurityConfig (login, CSRF, 401 for the API), OpenApiConfig
├── controller/    REST controllers
├── exception/     GlobalExceptionHandler (consistent JSON errors)
├── dto/           Request/response records (validation lives here)
├── model/         JPA entities: User, JobApplication, StatusChange
├── repository/    Spring Data repositories
└── service/       Business logic (ownership checks, history, follow-ups, CSV)

src/main/resources
├── db/migration/  Flyway SQL migrations
└── static/        Frontend (index.html, login.html, css/, js/)
```

## Running locally

**Requirements:** Java 21 and a MySQL database. Maven isn't needed because the project includes the Maven wrapper.

1. Create a database and user in MySQL:

   ```sql
   CREATE DATABASE job_tracker_db;
   CREATE USER 'jobtracker_user'@'%' IDENTIFIED BY 'your-password';
   GRANT ALL PRIVILEGES ON job_tracker_db.* TO 'jobtracker_user'@'%';
   ```

2. Set the password and start the app. By default it connects to `localhost:3307`. Set `DB_URL` to use another host or port.

   ```powershell
   # Windows PowerShell
   $env:DB_PASSWORD="your-password"
   .\mvnw spring-boot:run
   ```

   ```bash
   # macOS / Linux
   DB_PASSWORD=your-password ./mvnw spring-boot:run
   ```

3. Open <http://localhost:8080> and create an account.

Flyway creates and updates the tables automatically on startup.

## Running with Docker

```bash
cp .env.example .env      # then edit the passwords
docker compose up --build
```

The app runs on <http://localhost:8080> with its own MySQL container.

## Live demo

**Try it: <https://yassirzahid122-blip.github.io/jobtracker/>** (no sign-up).

This online version is the real frontend running on GitHub Pages with a small in-browser stand-in for the REST API (`js/static-demo.js`), which follows the same validation rules, follow-up default and status history as the backend. Your sample data stays in your browser. To try the actual Spring Boot backend, run it locally or with Docker (below). The workflow in `.github/workflows/pages.yml` publishes it on every push.

## Demo mode

Start the app with the `demo` profile to run a public demo without MySQL:

```bash
SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run
```

- The sign-in page shows a **Try the demo** button instead of the sign-in form. Each click creates a private sandbox account (`demo-xxxxxx`) filled with 7 made-up applications, with dates relative to today.
- Visitors never see each other's data. Sandboxes are deleted after 2 hours, and there are never more than 300 at once.
- Sign-up is turned off, and everything lives in an in-memory H2 database that is wiped on restart.
- Settings are in `src/main/resources/application-demo.properties`. Set `DEMO_SOURCE_URL` to show a "View the code" link in the demo banner.

| Demo sign-in | Demo dashboard |
|---|---|
| ![Demo sign-in](docs/screenshots/demo-login.png) | ![Demo dashboard with the sandbox banner](docs/screenshots/demo-dashboard.png) |

## Tests

```bash
./mvnw test
```

- **Unit tests** (`JobApplicationServiceTest`) cover follow-up defaults, status history and CSV escaping.
- **Integration tests** (`ApiIntegrationTest`) cover login, CSRF, registration, validation errors, the full create/update/delete flow, and checking that users can't read or delete each other's data.
- **Controller tests** (`JobApplicationControllerTests`) cover default values, newest-first sorting, readable validation errors, blocking `javascript:` links and the length limit on notes.
- **Migration tests** (`FlywayMigrationTest`) run the Flyway scripts on a real MySQL: a fresh database, and an older database created by Hibernate (its data must survive). They also start the app with Hibernate `validate`, so a mismatch between the entities and the tables fails the build. They use a throwaway `mysql:8.4` Docker container and are **skipped when Docker isn't running**. Without Docker, point them at any MySQL server whose user can create databases (each test makes and drops its own `migration_test_...` database; never use a server with data you care about):

  ```bash
  ./mvnw test -Dtest=FlywayMigrationTest -DmigrationTest.url=jdbc:mysql://localhost:3317/ -DmigrationTest.user=root -DmigrationTest.password=
  ```

## REST API

All endpoints are under `/api` and need a signed-in session. Requests that change data also need the CSRF token from `GET /api/auth/csrf`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account |
| POST | `/login` / `/logout` | Sign in / out (form fields `username`, `password`) |
| GET | `/api/auth/me` | Current user |
| GET | `/api/applications` | List your applications |
| POST | `/api/applications` | Add an application |
| GET | `/api/applications/{id}` | Get one application |
| PUT | `/api/applications/{id}` | Update an application |
| DELETE | `/api/applications/{id}` | Delete an application |
| GET | `/api/applications/{id}/history` | Status timeline |
| GET | `/api/applications/export` | Download as CSV |

Errors always come back in the same JSON format:

```json
{
  "status": 400,
  "message": "Please fix the highlighted fields.",
  "errors": { "companyName": "Company name is required" },
  "timestamp": "2026-12-15T12:00:00"
}
```

## Deployment

The Docker image runs on any container host (Render, Railway, Fly.io…).

**Public demo** (no database needed): set `SPRING_PROFILES_ACTIVE=demo`, and optionally `DEMO_SOURCE_URL` to your GitHub repository. Run a single instance, because the demo data and the rate limit are kept in memory.

**Real use with MySQL**: set these environment variables:

| Variable | Example |
|---|---|
| `DB_URL` | `jdbc:mysql://host:3306/job_tracker_db` |
| `DB_USERNAME` | `jobtracker_user` |
| `DB_PASSWORD` | your database password |
| `PORT` | set automatically by most hosts |

## Author

**Yassir Zahid**, B.S. in Information Technology, Northeastern Illinois University.
