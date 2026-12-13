# Boardly — Project Overview

## 1. Project Description

**Boardly** is a boarding-house management and discovery platform designed primarily for boarding-house owners and operators. It helps owners manage their properties, rooms, tenants, rent payments, income, expenses, vacancies, and estimated profit through one centralized system.

Boardly also supports students and workers searching for suitable boarding houses. By combining property management with tenant discovery, the platform aims to simplify boarding-house operations and make relevant property information easier to access.

AI will be integrated selectively to assist with business insights, listing creation, and tenant-property matching. The primary goal is to solve practical management problems rather than add AI features without a clear purpose.

## 2. Problem Statement

Many boarding-house owners rely on manual and disconnected methods to manage their businesses, including notebooks, spreadsheets, GCash transaction histories, social media, and personal records.

As the number of rooms and tenants increases, these methods can make it difficult to:

- Track rent payments and identify unpaid balances.
- Organize income and expenses.
- Calculate estimated monthly profit.
- Monitor occupied and vacant rooms.
- Maintain organized tenant and room records.
- Find suitable tenants when rooms become vacant.
- Understand the overall financial performance of their business.

Boardly aims to address these challenges by bringing essential management activities together in one platform.

## 3. Project Objectives

The main objectives of Boardly are to:

1. Centralize boarding-house management information.
2. Simplify rent-payment and tenant-record tracking.
3. Provide organized income and expense records.
4. Calculate estimated net profit from recorded financial data.
5. Improve visibility into room availability and occupancy.
6. Help owners promote vacant rooms and connect with potential tenants.
7. Introduce practical AI-assisted features that support business decisions.
8. Build a platform that can be tested and improved using feedback from real users.

## 4. Target Users

### Primary Users: Boarding-House Owners and Operators

Boardly primarily targets owners and operators, particularly those managing multiple rooms and tenants who need a simpler way to organize financial and operational records.

Their main needs include payment tracking, expense management, tenant organization, vacancy monitoring, and financial visibility.

### Secondary Users: Students and Workers

Students and workers use Boardly to discover available boarding houses based on their needs and preferences.

They may consider factors such as location, budget, room type, amenities, availability, and property rules.

## 5. Core Features

### A. Owner and Property Management
- Owner account registration and login.
- Boarding-house property profiles.
- Room creation and management.
- Room availability and occupancy status.
- Tenant records and assignments.

### B. Rent and Payment Tracking
- Record rent payments.
- View paid, pending, and overdue payments.
- Associate payments with tenants and rooms.
- Maintain payment histories.

Payment verification and status updates must be handled through a reliable process. Automated GCash verification should not be assumed unless an appropriate integration is implemented.

### C. Income and Expense Management
- Record rental income.
- Record business expenses.
- Categorize financial transactions.
- Review income and expense histories.
- Generate financial summaries.

### D. Financial Overview
- Display total recorded income.
- Display total recorded expenses.
- Calculate estimated net profit.
- Provide monthly financial summaries.
- Present financial information through dashboards and charts.

**Estimated Net Profit = Total Recorded Income − Total Recorded Expenses**

The result is an estimate based on the information entered into Boardly, not a guarantee of actual profit.

### E. Vacancy and Listing Management
- Identify vacant and occupied rooms.
- Create and manage property listings.
- Display room details, pricing, amenities, and availability.
- Help owners connect with potential tenants.

### F. Tenant Discovery
- Search available boarding houses.
- Filter listings by location, price, room type, amenities, and availability.
- View property details.
- Contact property owners.
- Receive relevant property recommendations when matching functionality is available.

### G. AI-Assisted Features
- **AI Business Assistant:** Helps owners interpret their recorded business information and answer questions about their operations.
- **AI Listing Generator:** Helps owners create clearer property descriptions.
- **Tenant-Property Matching:** Helps identify listings that align with a renter's preferences.
- **Business Insights:** Summarizes relevant financial or occupancy information to support owner decisions.

AI-generated insights must be grounded in available data. Boardly must not invent payment records, financial figures, room availability, or other business information.

## 6. AI and Technical Approach

Boardly will use a practical, incremental approach to AI development.

For the initial version, existing AI models may support language-based features such as listing generation and explanations of business data. A rule-based or weighted matching algorithm can initially compare renter preferences with property details.

A possible matching model may consider:

- Budget compatibility.
- Location preference.
- Room type.
- Amenities.
- Property rules.

The matching criteria and weights should be tested and refined using user feedback.

Boardly does not need to train a large AI model from scratch for its initial MVP. Specialized models or more advanced recommendation systems can be considered later if sufficient relevant data becomes available and the improvement justifies the cost and complexity.

Financial calculations and payment records should be handled by application logic and the database, not generated by the language model.

## 7. Minimum Viable Product (MVP)

The MVP should focus on the essential features needed to test whether Boardly solves real problems for boarding-house owners.

### Initial MVP Scope
1. Owner registration and login.
2. Property and room management.
3. Tenant management.
4. Rent-payment recording and status tracking.
5. Income and expense recording.
6. Estimated net profit calculation.
7. Basic owner dashboard.
8. Basic vacancy and listing management.

### Features to Consider After MVP Validation
- AI business assistant.
- AI-generated property listings.
- Advanced tenant-property matching.
- Advanced analytics and reporting.
- Automated payment verification.
- Additional integrations and mobile applications.

Features may be reordered based on development capacity, user feedback, and technical feasibility.

## 8. Business Model

Boardly plans to use a **freemium subscription model**.

| Plan | Proposed Price | Purpose |
|---|---:|---|
| Free | ₱0/month | Essential management features |
| Pro | ₱100/month | Additional management and financial-tracking capabilities |
| Premium | ₱190/month | Advanced financial features and AI-assisted tools |

These are proposed prices and feature tiers. They must be validated through actual MVP usage and willingness-to-pay testing before being treated as a proven business model.

### MVP plan access behavior

- New authenticated owner accounts are assigned to Free. The backend enforces the plan's property and room creation limits and restricts Pro financial and report APIs for Free accounts.
- Free rent tracking is limited to the current month; full rent history is a Pro feature. Profile, settings, verification, and privacy/account controls remain available on every plan.
- In the sample-data preview, owners can preview Free, Pro, or Premium feature access. Preview plan selection is temporary and uses fictional data; it does not create or change a subscription.
- The static owner signup walkthrough uses a demo-only verification preview. Public sample identity and business permit images were removed because they exposed identity-like details. The preview does not upload or verify documents, associate documents with an account, or change backend verification status; no account, payment, or subscription is created.
- Pro and Premium subscription activation and payment processing are not implemented. AI integrations are also not implemented; the Premium AI screen remains a demonstration only.
- The pricing page currently displays ₱99/month for Pro and ₱199/month for Premium, which differs from the proposed ₱100/₱190 figures above. The owner has not selected a final price.

## 9. Initial Market Focus

Boardly's initial target market is boarding-house owners and operators in Surigao del Sur, Philippines, with students and workers as secondary users.

The project will initially focus on understanding local owners' workflows and testing whether the platform is simple, useful, and reliable enough for regular use.

Any nationwide market-size figures should be treated as estimates unless supported by verified establishment data.

## 10. Success Metrics

Boardly's progress should be measured using practical indicators, including:

- Number of registered owners.
- Number of active boarding houses.
- Number of rooms and tenants managed.
- Number of payment records created.
- Number of income and expense transactions recorded.
- Frequency of owner dashboard usage.
- Repeat usage during the testing period.
- User satisfaction and reported time savings.
- Conversion from free to paid subscriptions.
- Number of active property listings and tenant inquiries.

Initial validation should prioritize repeat usage and demonstrated value over registration counts alone.

## 11. Development Principles

Boardly should follow these principles throughout development:

1. **Solve real problems first.** Prioritize features based on owner needs rather than adding unnecessary complexity.
2. **Keep the interface simple.** Make common tasks easy to understand and complete.
3. **Maintain data accuracy.** Use application logic for calculations and reliable database records as the source of truth.
4. **Protect user information.** Apply appropriate authentication, authorization, validation, and data-security practices.
5. **Use AI responsibly.** Ground AI responses in relevant data and clearly communicate uncertainty.
6. **Build incrementally.** Develop a functional MVP before introducing complex integrations.
7. **Validate assumptions.** Test usability, repeat usage, and pricing with actual users.
8. **Design for maintainability.** Organize the codebase into understandable modules with clear responsibilities.

## 12. Project Vision

Boardly aims to become a practical management and discovery platform for boarding-house communities, helping owners operate their businesses more efficiently while helping students and workers find suitable places to stay.

Its long-term direction is to make boarding-house management more organized, provide clearer financial visibility, and use AI where it delivers meaningful value.

**Core Value Proposition:**

> Manage your boarding house and understand your business in one simple platform.

**Project Positioning:**

> Boardly is a boarding-house management platform enhanced with AI to simplify operations, improve financial visibility, and support tenant discovery.
