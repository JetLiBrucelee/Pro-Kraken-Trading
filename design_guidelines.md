# Pro Kraken Trading - Design Guidelines

## Design Approach
**System:** Material Design with Kraken-inspired financial dashboard patterns
**Rationale:** Trading platforms require data density, clear hierarchy, and established trust patterns. Material Design provides robust components for complex data visualization while maintaining professional credibility.

## Typography System
- **Primary Font:** Inter (via Google Fonts CDN)
- **Headers:** 600-700 weight, sizes: text-3xl (dashboard titles), text-xl (section headers), text-lg (card headers)
- **Body:** 400-500 weight, text-base for content, text-sm for labels and meta info
- **Data/Numbers:** 500-600 weight, tabular-nums for consistent alignment

## Layout & Spacing
**Spacing Primitives:** Tailwind units of 2, 4, 6, and 8 (p-4, gap-6, m-8)
- Sidebar: w-64 fixed width
- Main content: max-w-7xl with px-6 horizontal padding
- Card spacing: p-6 internal, gap-4 between elements
- Dashboard grid: grid-cols-1 md:grid-cols-2 lg:grid-cols-3

## Component Library

### Navigation
- Fixed sidebar: Logo at top, main nav items with icons (Dashboard, Wallets, History, Send, P2P), user profile at bottom
- Top bar: Breadcrumbs, notifications icon, user dropdown

### Dashboard Cards
- Balance card: Large display with primary balance, secondary conversions below
- Transaction history: Table format with columns (Date, Type, Amount, Status, From/To)
- Market overview: Real-time price cards in grid layout with 24h change indicators
- Quick actions: Button group for Send, Receive, Buy, Swap

### Data Display
- Status badges: Pill-shaped with text-xs (Pending, Completed, Failed)
- Price displays: Monospace numbers with currency symbols
- Charts: Use Chart.js for line/candlestick charts showing price trends
- Tables: Striped rows, hover states, sortable headers

### Forms (Admin Panel)
- Input fields: border rounded-lg, focus ring, label above
- Action buttons: Primary (full), Secondary (outline)
- User management table: Expandable rows with inline edit capability

### Real-time Updates
- Live price ticker: Top of dashboard, scrolling or static grid
- Balance conversion: Automatic calculation display below main balance
- Transaction status: Auto-refresh with visual loading states

## Icons
**Library:** Heroicons (via CDN)
- Navigation: outline style, 24px
- Cards/Actions: solid style, 20px
- Status indicators: 16px

## Layout Structure

### User Dashboard (Kelly-Ann James)
1. **Header Bar:** Pro Kraken Trading logo, balance summary, notifications, profile
2. **Main Grid:**
   - Total Balance Card (lg:col-span-2): $1,420,530.00 AUD with BTC equivalent, pending status badge
   - Quick Stats Cards: BTC balance, ETH balance, portfolio change
3. **Transaction History:** Table showing Ausaf Credit Financial transfer (today's date, pending)
4. **Asset Portfolio:** Grid of cryptocurrency cards with real-time prices and holdings
5. **Quick Actions:** Send, Receive, P2P, Swap buttons

### Admin Dashboard
1. **Overview Metrics:** Total users, total balance, pending transactions
2. **User Management Table:** Search, filter, expandable rows with full user details
3. **Balance Management:** Quick top-up form with user selection, amount input, instant update
4. **Activity Log:** Recent admin actions with timestamps

## Animations
**Minimal approach:**
- Number transitions: CountUp.js for balance updates (0.5s duration)
- Loading states: Subtle pulse on pending transactions
- No scroll animations, no decorative motion

## Images
**No hero images** - This is a dashboard application focused on functionality and data.

## Accessibility
- Consistent form field styling across login and admin forms
- Clear focus indicators on all interactive elements
- Sufficient contrast for data readability
- ARIA labels for icon-only buttons