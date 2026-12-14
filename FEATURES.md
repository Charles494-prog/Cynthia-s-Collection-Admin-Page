# Features

`[x]` means there is evidence from the builder's own run. Independent grading is still to be done.
Unit tests are in `packages/core/test`. Browser evidence is kept in the main workspace.

## Admin

- [x] Sign-in required for every page and action, `apps/admin/lib/auth.ts` (evidence)
- [x] "the admin confirms the payment", Orders, `apps/admin/app/(host)/orders` (order, confirm)
- [x] Payment not found with a reason, then Preparing and Completed (evidence)
- [ ] Cancel an order, which returns its stock once (unit tested, not clicked in the browser run)
- [ ] Search and filters (search is unit tested, not typed in the browser run)
- [x] Products managed in the admin: add, stock, price, `apps/admin/app/(host)/products` (evidence)
- [ ] Edit, hide and delete a product (stock editing is unit tested, the buttons were not clicked)
- [x] "configured by the host": InstaPay QR upload with preview, shown in the shop after saving (evidence)
- [x] Social links are configurable in Settings (evidence)
- [ ] Delivery fee, pickup, store name and front page text in Settings (built, not clicked)
- [x] Export finished orders to Excel, then clear them, `apps/admin/app/(host)/export` (evidence)

## One-way doors

All are `untested by user`. Try them on the local sample database first.

1. **Confirming a real payment.** It tells the customer they paid, and there is no undo. Place an order, send a number, and open it in admin. Check your bank or GCash app yourself before pressing Confirm. The website never checks a payment by itself.
2. **Cancelling an order.** Stock goes back once and it cannot be reopened. Note a product's stock, order it, cancel, and check that the stock is back. Refunds are sent by you, outside the website.
3. **Clearing exported orders (permanent deletion).** Complete one order and leave another open. In Export, create the file, download it, open it in Excel and compare the total. Tick the box, read the dialog, then delete. Check that the open order and the product stock are unchanged, and that the customer's link shows "This order is finished".
4. **Deleting a product.** It and its photo are gone for good. Delete a sample product and check that an older order still shows its name and price. Hide it instead if you may sell it again.
5. **Changing the live database structure.** Run only from the admin project: `npm run db:migrate -- --yes`. Make a Turso backup first, and check the database name it prints when you leave out `--yes`.
6. **Publishing.** Before sharing the shop link, scan the live QR with your own phone, pay ₱1 to yourself, and check the name. Make sure no product says Sample.
