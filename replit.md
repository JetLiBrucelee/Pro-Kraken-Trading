# Pro Kraken Trading

A professional cryptocurrency trading platform with user and admin dashboards, real-time crypto price tracking, and secure authentication.

## Overview

Pro Kraken Trading is a full-stack cryptocurrency trading platform that provides:
- User dashboard with portfolio overview, real-time crypto conversions, and transaction history
- Admin dashboard for user management and balance top-up functionality
- Real-time cryptocurrency prices (Bitcoin, Ethereum, Ripple, Litecoin)
- P2P trading interface, send/receive crypto features

## User Accounts

### User Account (Kelly-Ann James)
- **Email:** cjatsspeedwaay@gmail.com
- **Password:** RyanJames20102003!
- **Initial Balance:** $1,420,530.00 AUD (pending transfer from Ausaf Credit Financial)

### Admin Account
- **Email:** admin@prokraken.com
- **Password:** admin123

## Project Structure

```
├── client/                 # Frontend React application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   │   ├── ui/         # Shadcn UI components
│   │   │   └── app-sidebar.tsx
│   │   ├── hooks/          # Custom React hooks
│   │   ├── lib/            # Utilities and context providers
│   │   │   ├── auth-context.tsx
│   │   │   ├── theme-provider.tsx
│   │   │   └── queryClient.ts
│   │   ├── pages/          # Page components
│   │   └── App.tsx         # Main app with routing
│   └── index.html
├── server/                 # Backend Express server
│   ├── routes.ts           # API routes
│   ├── storage.ts          # In-memory data storage
│   └── index.ts            # Server entry point
└── shared/                 # Shared types and schemas
    └── schema.ts           # Data models
```

## Key Features

1. **Authentication System**
   - Session-based authentication
   - Role-based access control (user/admin)
   - Secure password handling

2. **User Dashboard**
   - Total balance display with real-time crypto conversions
   - Quick actions (Send, Receive, P2P, Swap)
   - Transaction history with status badges
   - Market overview with live prices

3. **Admin Dashboard**
   - User management table
   - Balance top-up functionality (instant updates)
   - Platform statistics

4. **Real-Time Crypto Prices**
   - Live prices from CoinGecko API
   - 30-second refresh interval
   - Fallback prices for offline mode

## API Endpoints

- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/session` - Check session
- `GET /api/prices` - Get crypto prices
- `GET /api/user/data` - Get user balances and transactions
- `POST /api/transactions/send` - Create send transaction
- `GET /api/admin/users` - Get all users (admin only)
- `POST /api/admin/topup` - Top up user balance (admin only)

## Tech Stack

- **Frontend:** React, TypeScript, Tailwind CSS, Shadcn UI, Tanstack Query, Wouter
- **Backend:** Express.js, TypeScript
- **State Management:** React Query for server state
- **Styling:** Tailwind CSS with custom design system

## Development

The application runs on port 5000 with Vite for hot module replacement.

```bash
npm run dev
```
