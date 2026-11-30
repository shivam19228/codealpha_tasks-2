# LinkUp – Connect. Share. Discover.

**LinkUp** is a full-stack, Instagram-inspired social networking platform built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and MySQL**. Developed for **CodeAlpha Internship Task 2**, it provides real database persistence, JWT authentication, image uploads, social feeds, follow relationships, search, and live notifications.

---

## Features

- **Authentication & Security**
  - User registration with username & email uniqueness validation
  - Login with email or username and secure logout
  - Password hashing with `bcrypt`
  - Stateless `JWT` authentication & protected API routes
- **User Profiles**
  - View own and other users' profiles (`profile.html`, `profile.html?id=<userId>`)
  - Dedicated Edit Profile page (`edit-profile.html`) with profile picture upload, bio, location, and username updates
  - Dynamic counts for posts, followers, and following
  - Interactive Followers and Following lists
- **Posts & Media**
  - Create posts with text captions and/or image uploads (`multer`)
  - Edit and delete your own posts (ownership verified server-side)
  - Reverse-chronological ordering with Grid & Feed profile views
- **Interactions**
  - Like and unlike posts (with duplicate-like prevention & double-tap heart animation)
  - Add and delete comments (ownership verified server-side)
  - Instant UI updates without page reloads
- **Social Feed & Discovery**
  - **Latest** feed and **Following** feed tabs
  - "Suggested for you" discovery sidebar
  - Real-time debounced user search by username or full name
- **Notifications**
  - Automatic notifications for new followers, post likes, and comments
  - Unread notification badge in navigation & mark-as-read controls

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript (ES6+), Responsive Design |
| Backend | Node.js, Express.js, REST APIs |
| Auth & Security | JWT (`jsonwebtoken`), `bcrypt`, CORS, Parameterized SQL |
| File Uploads | `multer` (stored in `backend/uploads/`) |
| Database | MySQL (`mysql2/promise`) |

---

## Project Structure

```text
LinkUp/
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── profile.html
│   ├── edit-profile.html
│   ├── search.html
│   ├── notifications.html
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── api.js
│   │   ├── auth.js
│   │   ├── edit-profile.js
│   │   ├── feed.js
│   │   ├── nav.js
│   │   ├── notifications.js
│   │   ├── posts.js
│   │   ├── profile.js
│   │   └── search.js
│   └── assets/
├── backend/
│   ├── config/
│   │   ├── db.js
│   │   ├── initDb.js
│   │   └── schema.sql
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── notificationController.js
│   │   ├── postController.js
│   │   └── userController.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   ├── errorMiddleware.js
│   │   ├── uploadMiddleware.js
│   │   └── validateMiddleware.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── commentRoutes.js
│   │   ├── notificationRoutes.js
│   │   ├── postRoutes.js
│   │   └── userRoutes.js
│   ├── tests/
│   │   └── api.test.js
│   ├── uploads/
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── .gitignore
└── README.md
```

---

## Screenshots

> Add screenshots of your running application here before publishing to GitHub:
- `Login & Registration`
- `Home Feed (Latest & Following)`
- `User Profile & Followers Modal`
- `Search Users & Notifications`

---

## Installation & Setup

### 1. Prerequisites
- **Node.js** (v18+ recommended)
- **MySQL** (v8.0+ or MariaDB 10.4+)

### 2. Install Backend Dependencies
```bash
cd backend
npm install
```

### 3. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your MySQL credentials and a strong JWT secret:

```env
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=linkup

JWT_SECRET=replace_with_a_strong_random_secret_key
JWT_EXPIRES_IN=7d

CORS_ORIGIN=http://localhost:5000,http://127.0.0.1:5000
```

### 4. Initialize MySQL Database
You can initialize `linkup` automatically with Node:
```bash
cd backend
npm run init-db
```
Or import `backend/config/schema.sql` directly in MySQL Workbench / CLI:
```bash
mysql -u root -p < backend/config/schema.sql
```

### 5. Run the Application
Start the Express server (which serves both the `/api` endpoints and the `frontend/` UI):
```bash
cd backend
npm start
```
Then open **http://localhost:5000/login.html** in your browser.

### 6. Run Automated API Tests
```bash
cd backend
npm test
```

---

## API Documentation

All protected endpoints require `Authorization: Bearer <token>`.

### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register a new user |
| POST | `/api/auth/login` | Public | Authenticate with email/username & password |
| GET | `/api/auth/me` | Protected | Get logged-in user details and counts |
| POST | `/api/auth/logout` | Protected | Confirm logout |

### Users & Follows (`/api/users`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/users/search?q=` | Protected | Search users by username or full name |
| GET | `/api/users/suggestions` | Protected | Get suggested users to follow |
| GET | `/api/users/:id` | Protected | Get user profile with dynamic counts |
| PUT | `/api/users/profile` | Protected | Update profile & upload `profile_picture` |
| POST | `/api/users/:id/follow` | Protected | Follow a user |
| DELETE | `/api/users/:id/follow` | Protected | Unfollow a user |
| GET | `/api/users/:id/followers` | Protected | List followers of a user |
| GET | `/api/users/:id/following` | Protected | List users followed by a user |

### Posts, Likes & Comments (`/api/posts`, `/api/comments`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/posts/feed?filter=latest\|following` | Protected | Get social feed posts |
| GET | `/api/posts/user/:userId` | Protected | Get all posts by a user |
| GET | `/api/posts/:id` | Protected | Get single post with comments |
| POST | `/api/posts` | Protected | Create a post (`multipart/form-data` with optional `image`) |
| PUT | `/api/posts/:id` | Protected | Edit own post |
| DELETE | `/api/posts/:id` | Protected | Delete own post |
| POST | `/api/posts/:id/like` | Protected | Like a post |
| DELETE | `/api/posts/:id/like` | Protected | Unlike a post |
| GET | `/api/posts/:id/comments` | Protected | List comments on a post |
| POST | `/api/posts/:id/comments` | Protected | Add a comment to a post |
| DELETE | `/api/comments/:id` | Protected | Delete own comment |

### Notifications (`/api/notifications`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/notifications` | Protected | Get notifications & unread count |
| GET | `/api/notifications/unread-count` | Protected | Get unread notification count |
| PATCH | `/api/notifications/:id/read` | Protected | Mark a notification as read |
| PATCH | `/api/notifications/read-all` | Protected | Mark all notifications as read |
