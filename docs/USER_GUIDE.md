# User guide

StockFlow helps a small shop or warehouse keep track of what is in stock, what was sold and what needs reordering.

## 1. Signing in

Open the application URL. You see the sign-in page.

- **Existing account:** enter your email and password, click **Sign in**.
- **New account:** click **Create one**, fill in name, email and a password (8+ characters with a letter and a digit). The very first account created in a fresh installation becomes the **administrator**; everyone after that is **staff** until an administrator promotes them.
- Demo accounts: `admin@stockflow.local` and `staff@stockflow.local`, password `Password123!`.

Your session lasts 8 hours; afterwards you are returned to the sign-in page. Use the menu under your name (top-right) to open **My profile** or **Log out**.

*(Screenshot: login page)*

## 2. Roles

| Action | Staff | Admin |
|--------|:-----:|:-----:|
| View everything, dashboard, reports, CSV export | ✓ | ✓ |
| Create / edit / delete products and categories | ✓ | ✓ |
| Record stock movements, make sales | ✓ | ✓ |
| Create / edit / delete suppliers | – | ✓ |
| Cancel a sale (restores stock) | – | ✓ |
| Manage users (roles, deactivate, delete) | – | ✓ |

## 3. Dashboard

The first page after login shows:

- six KPI cards: products, units in stock, stock value at cost, low-stock items, sales today, sales this month;
- a revenue chart for the last 30 days and a doughnut of units per category;
- the low-stock list and the five most recent sales.

Click **View all** on the low-stock card to open the product list already filtered.

*(Screenshot: dashboard)*

## 4. Products

**Products** in the sidebar lists every item with its category, supplier, prices, stock and status badge (In stock / Low stock / Out of stock).

- **Search** by name or SKU; filter by category, supplier or "Low stock only"; choose a sort order. The list updates as you type.
- **Add product**: fill in SKU (letters, digits, `-` or `_`), name, category, prices and the opening quantity. The opening quantity is recorded as a stock-in movement.
- **Edit** (pencil icon): change details or the reorder level. Stock itself is changed on the *Stock movements* page so that every change is logged.
- **Stock history** (clock icon): shows every IN/OUT/ADJUST movement for the product with date, note and user.
- **Delete** (bin icon): a product that appears in a past sale cannot be deleted; the system tells you why.

*(Screenshot: product list and add-product form with validation message)*

## 5. Categories and suppliers

Both pages work the same way: a table with **Add**, **Edit** and **Delete** buttons and a modal form. A category that still has products cannot be deleted (the button is disabled and the product count is shown). Suppliers can be read by everyone but only edited by administrators.

## 6. Stock movements

Use this page every time goods physically arrive or leave without a sale.

1. Choose the product (the current quantity is displayed).
2. Choose the type:
   - **Stock in** – delivery from a supplier, quantity is added;
   - **Stock out** – breakage, loss, internal use; you cannot remove more than you have;
   - **Adjust** – stock-take: enter the quantity you actually counted and the system records the difference.
3. Enter the quantity and an optional note, click **Save movement**.

The history on the right can be filtered by type and product.

*(Screenshot: stock movement form)*

## 7. Sales

The **Sales** page is a simple point-of-sale screen.

1. Pick a product and quantity, press **+** to add it to the cart. Out-of-stock products are greyed out and you cannot add more than the available quantity.
2. Repeat for every item; remove a line with the ✕ icon. The total updates automatically.
3. Optionally type a customer name, then click **Complete sale**.

The sale is saved, stock is reduced, and a receipt window opens that you can print. The history on the right can be filtered by date range; click a sale number to see its lines. Administrators can cancel a sale with the ↺ button, which puts the items back into stock and records matching stock-in movements.

*(Screenshot: sale with cart and receipt)*

## 8. Reports

- **Export to CSV** – inventory, sales or stock movements; files open in Excel.
- **Top selling products** and **Revenue per day** for the chosen period (7, 30, 90 or 365 days).
- **Stock value by category** and the **Reorder list** with a suggested order quantity (twice the reorder level minus current stock).

## 9. Users (administrators)

Change a user's role with the drop-down, switch the account on or off with the toggle, or delete it. You cannot change or delete your own account; ask another administrator.

## 10. My profile

Shows your account details and lets you change your password (current password required).

## 11. Tips and troubleshooting

- A red message under a field means the value was rejected (by the browser or the server); fix it and submit again.
- "Your session has expired" – just sign in again.
- On phones the sidebar is hidden behind the ☰ button and tables are displayed as cards.
