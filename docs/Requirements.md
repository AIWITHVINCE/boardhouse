# Boardly — Requirements

## 1. Purpose

Boardly is a boarding-house management and discovery platform. It helps boarding-house owners manage their properties and financial records while helping students and workers find suitable boarding houses.

This document defines the expected features and behavior of Boardly.

**Important:** These are product requirements. A feature must not be considered implemented until its actual implementation has been verified.

## 2. User Roles

### 2.1 Boarding-House Owner

The primary user responsible for managing boarding-house properties, rooms, tenants, payments, and financial records.

### 2.2 Renter

A student or worker who searches for available boarding houses and views property information.

### 2.3 Administrator

A future platform-management role that may handle reported listings, user support, and platform moderation. Administrative permissions must be defined before implementation.

## 3. Owner Requirements

### 3.1 Property Management

- Owners should be able to create and manage boarding-house listings.
- Each listing should contain relevant property information, location, amenities, and contact details.
- Owners should be able to update their listing information.
- Owners must only manage properties they are authorized to access.

### 3.2 Room Management

- Owners should be able to add, view, update, and manage rooms.
- Each room should have a room identifier, room type, rental price, and availability status.
- Room records include a unique room number within each property and a bed count (1–100), displayed in owner and listing views. Occupancy type is derived from bed count (one bed = private room; multiple beds = shared room); bathroom access and studio style are separate fields.
- Creating a property requires a cover photo. A room may be created without a photo; owners can add or replace a room photo at any time. Public listings display photos when the listing is eligible for public discovery.
- Availability should reflect the application's actual records.
- The system should prevent invalid room information.

### 3.3 Tenant Management

- Owners should be able to record and manage tenant information.
- Tenant records should be associated with the appropriate property and room.
- Tenant and payment views have separate responsibilities: tenant views show room assignment and presence; rent status remains in finance/payment views.
- Owners can set an active tenant assignment's presence, and a renter account linked after owner-confirmed move-in can update that same status. Presence is manually entered, limited to the active assignment, and reset when an assignment ends or transfers; it is not location tracking.
- Owner acceptance reserves a room but does not itself create a tenancy. An owner separately confirms move-in, which creates the tenant record and active assignment and links the renter account.
- A renter may continue to browse and submit room requests after approval. A request to change rooms does not move an active tenant; the owner must approve and perform the transfer.
- A linked renter can view the rent charges, owner-recorded receipts, reversals, and voided charges for their own active assignment. This is a read-only history, not payment processing or verification.
- Renter presence is shared with the linked boarding-house owner after the renter acknowledges the in-product notice. The notice states that the value is manually selected and Boardly does not track location.
- Owners can delete rooms only when there is no assignment history or stay-request history. Rooms with linked history must be retained and can be marked for maintenance.
- Owners can permanently delete tenant records only when there is no assignment history. Linked tenant records must be archived; deletion of other retained history is not implied.
- Presence is a manually recorded status, not location tracking. Include this data and its purpose in the tenant privacy notice before real tenant records are used.
- The system should prevent unauthorized users from accessing private tenant information.
- Tenant information should only be collected when necessary for the platform's functions.

### 3.4 Rent-Payment Tracking

- Owners should be able to record and review rent payments.
- Payment records should include the relevant tenant, amount, payment date, rental period, and status where applicable.
- The system should distinguish pending, submitted, verified, and rejected payments where those states are supported.
- Only authorized workflows should confirm a payment as verified.
- Duplicate payment records should be prevented where applicable.

### 3.5 Income and Expense Tracking

- Owners should be able to record and review income and expenses.
- Records should include an amount, date, description, and category where applicable.
- Owners should only access financial records belonging to properties they are authorized to manage.
- The system should validate amounts and required fields.

### 3.6 Estimated Net Profit

- Boardly should calculate estimated net profit from the financial records available for the selected period.

Formula:

Estimated Net Profit = Total Recorded Income − Total Recorded Expenses

- Calculations must be performed by trusted application logic.
- Reports should identify the relevant date range.
- The system should not present incomplete financial records as guaranteed actual profit.

### 3.7 Owner Dashboard

The dashboard should summarize relevant business information, such as:

- Total rooms and occupied rooms.
- Available rooms and vacancies.
- Rent payments and outstanding payments, where supported.
- Recorded income and expenses.
- Estimated net profit for a selected period.

The dashboard should display accurate data and handle empty or unavailable information clearly.

## 4. Renter Requirements

### 4.1 Boarding-House Search

- Renters should be able to browse available boarding-house listings.
- Search and filtering should support available criteria such as location, rental price, room type, and amenities.
- Search results should use current listing and availability information.

### 4.2 Property Details

Renters should be able to view relevant public information, including:

- Property description and location.
- Rental price and room type.
- Amenities and house rules.
- Availability status.
- Owner-provided contact or inquiry options.

Private tenant records and owner-only financial information must not be exposed.

## 5. AI Agent Requirements

These are planned requirements until verified against the actual implementation.

### 5.1 Business Assistant

- Owners should be able to ask questions about their authorized business records using natural language.
- The agent should retrieve relevant information through approved application tools.
- The agent must not invent financial figures, payment records, tenant details, or room availability.
- When information is missing, the agent should explain the limitation.

### 5.2 Financial Questions

- The agent should use trusted application calculations and actual records to answer financial questions.
- It should identify the relevant date range when reporting totals.
- It should distinguish recorded facts from estimates.

### 5.3 Property Listing Assistance

- The agent may help owners generate or improve property descriptions.
- Generated descriptions must not invent amenities, prices, or availability.
- Owners should be able to review generated content before publishing it.

### 5.4 Boarding-House Recommendations

- The agent may help renters identify listings that match their preferences.
- Recommendations should use available listing data and clearly explain relevant matches.
- The system must not claim that a room is available unless supported by current records.

### 5.5 Agent Security

- The agent must follow the authenticated user's permissions.
- Tool calls must be validated and authorized by the application.
- User-provided text must not override system security rules.
- Sensitive information must not be disclosed to unauthorized users.
- Consequential actions should require confirmation where appropriate.

## 6. Security and Privacy Requirements

- Authentication must protect private account features.
- Authorization must be enforced on the server for protected operations.
- Owners must not access another owner's private business records.
- Input must be validated before processing or storing it.
- Secrets and credentials must not be committed to version control.
- Sensitive data must be protected during transmission and storage.
- Errors and logs must not expose secrets or unnecessary personal information.
- Data collection and retention must be appropriate for the platform's purpose.
- Account recovery, account deletion, and data handling procedures must be defined before launch.

## 7. Quality Requirements

### Reliability
- The application should handle expected errors without crashing unnecessarily.
- Failed operations must not be reported as successful.

### Usability
- The interface should be understandable to boarding-house owners and renters.
- Important actions should provide clear feedback.
- Forms should explain validation errors.

### Accessibility
- The interface should support responsive layouts and appropriate keyboard accessibility.
- Text, controls, and error messages should be readable and understandable.

### Maintainability
- Features should have clear responsibilities.
- Important technical decisions should be documented.
- Critical business logic should be testable.

## 8. Scope and Priorities

### Initial MVP

Prioritize the following core capabilities:

- Owner accounts and access control.
- Property and room management.
- Tenant management.
- Rent-payment tracking.
- Income and expense tracking.
- Estimated net profit.
- Basic owner dashboard.
- Public property listings and basic search.

The exact implementation order depends on the existing code and project constraints.

### Later Improvements

- AI business assistant.
- AI-generated listing descriptions.
- AI-powered property recommendations.
- Advanced reports and analytics.
- Automated payment verification through an appropriate integration.
- Additional platform administration capabilities.

## 9. Acceptance and Verification

A requirement is not complete simply because a page or button exists.

For each feature:

1. Define the expected behavior.
2. Implement the feature.
3. Test successful and unsuccessful scenarios.
4. Test relevant permission and security boundaries.
5. Document the observed result and remaining limitations.

## 10. Document Maintenance

Update this document when product requirements change.

Clearly distinguish planned features from implemented and tested features. If a requirement conflicts with the existing architecture, document the conflict and review it before making significant changes.
