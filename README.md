# Boardly

Boardly is a React, TypeScript, and Vite frontend prototype for boarding-house owners and people looking for rooms in the Philippines.

## Run locally

```sh
npm install
npm run dev
```

The app opens on the public landing page. Register or log in to try the mock renter flow, or select **Preview owner dashboard (mock data)** on the landing page to explore the owner experience. The owner workspace is for property management only; renters enter through the separate renter flow.

## Prototype workflows

- Owners can edit a property's Philippine address and select its exact public map pin. The address and pin appear in renter search results.
- Owners can list shared house amenities (such as CCTV, free Wi-Fi, laundry, kitchen access, or parking), set a curfew and gender policy, and specify amenities for each room. Renters can review these details before requesting a stay.
- Renters can search the sample listings by city, barangay, province, or postal code; view listing pins and details; message an owner; and request a room.
- Renters can filter room listings by maximum rent, single/shared room type, must-have amenities, house gender policy, and curfew.
- Owners can review, accept, or decline stay requests. Accepting a request marks the room occupied and adds the renter to the tenant list.
- After an owner approves a stay, the renter confirms they've moved in before a simulated monthly rent payment becomes available. Renters can message the owner and review payment history; the updated payment status appears in the owner dashboard.
- Owner applications use a five-stage account, property, verification, review, and pending flow. The demo verification preview contains no public identity-document samples and does not upload or verify documents. Owner login is not connected and cannot look up an application or grant access; the separate owner dashboard preview is clearly labeled sample data.
- The landing page includes Free (₱0/month), Pro (₱100/month), and Premium (₱190/month) owner plans. Selecting Free opens the owner application preview; selecting Pro or Premium shows a frontend-only confirmation that no payment was made and payment integration is not yet available.
- The public landing, registration screens, renter flows, and owner workspace share a responsive navy-and-blue SaaS style, with larger readable text, improved logo visibility, clear contrast, and reduced-motion support.
- Renter and login forms validate input locally. They do not create or authenticate real accounts. Passwords are never intentionally stored, logged, or included in mock dashboard data.
- The owner workspace includes Dashboard, My Property, Rooms, Tenants, Payments, Expenses, Financial Overview, Vacancies, Listings, AI Assistant, Reports, Notifications, Owner profile, Settings, property location, stay requests, and messages. Its property figures use fictional example data based on 25 rooms, 22 occupied rooms, 3 vacancies, ₱68,000 monthly income, ₱25,500 expenses, and ₱42,500 estimated profit.
- Dashboard data, messages, stay requests, and demo payments exist only in page memory. Changes are cleared when leaving or refreshing the preview; sensitive personal information should not be entered.

The app uses sample listing data and does not have accounts, a backend, a payment provider, or cross-device synchronization. Demo payment actions do not transfer real money. Owner dashboard preview data is sample data. The owner and renter page separation is navigation/UI only and is not an authentication or authorization boundary. Listing addresses and map pins are intentionally public in this prototype.

## Maps

Maps are rendered with Leaflet and OpenStreetMap tiles, with attribution shown on the map. Tile loading requires an internet connection and is subject to the OpenStreetMap tile usage policy. Listing search filters the sample data; it does not geocode arbitrary addresses.

## Public landing-page QR code

The printable PNG QR code is [public/boardly-landing-qr.png](./public/boardly-landing-qr.png). It opens the public landing page at `https://ubiquitous-platypus-bfb46e.netlify.app/`.

Print the PNG without cropping its white border. If the public URL changes, regenerate the QR asset and update this destination.

## Checks

```sh
npm run build
npm run lint
```
