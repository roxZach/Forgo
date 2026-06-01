<div align="center">
  <img src="logo.svg" alt="Forgo Logo" width="120" height="120" />
  <h1>Forgo — Subscription Manager</h1>
  <p>A beautifully designed, mobile-first web application to manage, track, and optimize all of your subscriptions in one place.</p>
</div>

---

## ✨ Features

- **🔄 Real-time Cloud Sync:** Powered by Firebase Authentication and Firestore, ensuring your data is instantly updated and available across all your devices.
- **📱 Mobile-First Design:** Features a highly responsive layout with a sleek, floating glassmorphism navigation bar for a premium mobile experience.
- **🖼️ Automatic Brand Logos:** Instantly fetches the official logo of any subscribed service using the Clearbit Logo API (with beautiful emoji color fallbacks).
- **📊 Analytics & Insights:** Built-in charts and breakdowns of your monthly, yearly, and weekly subscription spending.
- **🔔 Trial & Renewal Tracking:** Easily track free trials and upcoming renewal dates so you never get unexpectedly charged.
- **💱 Multi-Currency Support:** Supports USD ($), EUR (€), GBP (£), JPY (¥), INR (₹), and BDT (৳).

## 🛠️ Tech Stack

- **Frontend:** Vanilla JavaScript (ES Modules), HTML5, CSS3
- **Backend & Database:** Firebase Authentication, Cloud Firestore
- **Hosting:** Firebase Hosting
- **External APIs:** Clearbit Logo API

## 🚀 Getting Started Locally

To run the application on your local machine for development:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/forgo.git
   cd forgo
   ```

2. **Start a local development server:**
   Using `live-server` is recommended for instant hot-reloading when editing HTML, CSS, or JS files.
   ```bash
   npx live-server
   ```
   *Note: Ensure you access the app via `http://localhost:8080` (not `127.0.0.1`) so that Firebase Authentication popups work correctly.*

## ☁️ Deployment

This app is pre-configured for Firebase Hosting. To deploy your changes to the live site:

1. Install the Firebase CLI:
   ```bash
   npm install -g firebase-tools
   ```
2. Login to your Firebase account:
   ```bash
   firebase login
   ```
3. Deploy the application:
   ```bash
   firebase deploy
   ```

## 🔒 Security Rules

For real-time syncing to work properly, ensure your Firebase Firestore rules are set up as follows:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      // Users can only read and write their own documents
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```
