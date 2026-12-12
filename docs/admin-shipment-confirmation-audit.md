# Admin shipment confirmation

Read-only audit of Backend commits `7e3b1f5` and `7ce40a4`.

- Endpoint: `PATCH /api/shipments/{id}/confirm-received`. `id` is the shipment ID, not the order ID. Admin must send `{ verificationNote: string }`, trimmed length 10–1000. `deliveryVerified: true` is required only for Farm Operators.
- `7e3b1f5` explicitly states that Admin can confirm immediately after the currently linked GHN order reports delivery. There is no 48-hour condition or early-confirmation error in this endpoint.
- The shipment must be open (`PENDING`, `SHIPPED`, `IN_TRANSIT`), linked to a completed `DELIVERY` harvest, and have the current GHN order code, raw status `delivered`, delivery-report timestamp, and matching applied delivery evidence in `shipment_events`. Backend revalidates all conditions in a transaction.
- `GET /api/shipments/admin` and `GET /api/shipments/orders/{orderId}` expose `ghn_order_code`, `ghn_raw_status`, `ghn_delivery_reported_at`, `confirmed_by`, `confirmed_by_role_id`, `confirmed_at`, plus `receiptConfirmation` and `adminConfirmation`. `adminConfirmation.eligible` also checks GHN order state `CREATED` and the completed delivery harvest. These list projections omit `delivery_result` and `ghn_order_state`; absent fields must remain unknown in the UI.
- `receiptConfirmation` contains `confirmed`, `confirmedBy`, `confirmedAt`, `confirmationSource` (`ADMIN_OVERRIDE`, `FARM_OPERATOR`, `CUSTOMER`). `adminConfirmation` contains `eligible`, `reason`, `ghnOrderCode`, `ghnDeliveryReportedAt`.
- Success sets shipment `status = DELIVERED`, `delivery_result = SUCCESSFUL`, `confirmed_at` and `delivered_at` to the current timestamp, and records the Admin actor/source and audit note. This endpoint does not directly update `orders.status`.
- GHN's delivery report is carrier evidence, separate from receipt confirmation. `7ce40a4` documents that the callback does not confirm receipt or shipping-fee payment.
- Missing/invalid Admin note returns 400. Closed/already confirmed shipment, incomplete delivery harvest, missing GHN evidence, or a current GHN order that is not delivered returns 409. There is no waiting-period error to map.

Sources: `Backend/src/routes/shipment.routes.js`, `controllers/shipment.controller.js`, `services/shipment.service.js`, `models/shipment.model.js`, and `routes/webhook.routes.js`. Backend was not modified.

Frontend follows the user's clarified choice: enable immediately when GHN/server eligibility permits; do not add a client-only 48-hour lock. The action is shipment-scoped, so order confirmation controls were not added. Order queries are invalidated after successful receipt confirmation.
