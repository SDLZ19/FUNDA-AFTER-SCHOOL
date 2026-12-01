# Mobile device testing

## Run Funda on a phone over the local network (Windows)

Use a dedicated local test database and test accounts. Do not expose production
data or credentials on the LAN.

1. In Windows PowerShell, find the PC's Wi-Fi/Ethernet IPv4 address with
   `ipconfig`. Use the address on the same network as the phone.
2. In an elevated PowerShell window, allow the local app ports if Windows
   Firewall blocks them:

   ```powershell
   New-NetFirewallRule -DisplayName "Funda mobile frontend (5173)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow
   New-NetFirewallRule -DisplayName "Funda mobile API (3001)" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow
   ```

3. In `backend/.env` (untracked), temporarily set the API's allowed frontend
   origin and its public frontend URL; keep the API database URL pointed at the
   dedicated test database:

   ```env
   ALLOWED_ORIGINS="http://<PC-LAN-IP>:5173"
   FRONTEND_URL="http://<PC-LAN-IP>:5173"
   ```

   The frontend reads Vite variables from `frontend/.env.local`, not
   `backend/.env`. Add the API's LAN URL there:

   ```env
   VITE_API_URL="http://<PC-LAN-IP>:3001/api"
   ```

   The API client otherwise defaults to `http://localhost:3001/api`, which
   would make a phone call itself instead of your PC.
4. Start the API and frontend in separate terminals:

   ```powershell
   cd backend
   npm run dev
   ```

   ```powershell
   cd frontend
   npm run dev -- --host 0.0.0.0
   ```

5. On the phone, visit `http://<PC-LAN-IP>:5173`. Both devices must be on the
   same network. Google sign-in also requires this origin in the Google OAuth
   Web client's authorized JavaScript origins; use email/password login if it
   has not been added.
6. Remove the temporary firewall rules when the test is complete:

   ```powershell
   Remove-NetFirewallRule -DisplayName "Funda mobile frontend (5173)"
   Remove-NetFirewallRule -DisplayName "Funda mobile API (3001)"
   ```

## Manual checklist

Run each flow on **iOS Safari** and **Android Chrome**. Use seeded test accounts
and never capture real learner/payment data in screenshots.

- [ ] Log in with email/password; try Google sign-in if the LAN origin is
      authorized.
- [ ] Sign up a test account and verify visible validation errors.
- [ ] Create a learner profile and save the personal, school, guardian,
      emergency-contact, address, and next-of-kin sections.
- [ ] Rotate the phone while editing; confirm typed values remain.
- [ ] Start programme registration, choose a learner/programme, and advance
      through the steps.
- [ ] Take a photo for certified-results upload; confirm the selected filename,
      size, and type are shown and the image remains legible.
- [ ] Open payment instructions and copy the account number and reference;
      confirm visible copy feedback.
- [ ] Upload a payment proof and check the confirmation/status message.
- [ ] Open the administrator area and open/close the navigation drawer using
      its button, overlay, and Escape/keyboard controls where supported.
- [ ] Review a results document; check the image/PDF action and keep review
      controls reachable.
- [ ] Verify a payment using a test proof.
- [ ] Search and filter the audit log; expand details and use pagination.
- [ ] Check portrait and landscape at 320–414 CSS px and tablet width.
- [ ] Zoom browser content to 200% and enable larger system text; confirm there
      is no page-level horizontal scroll and primary actions remain reachable.
- [ ] Use keyboard navigation and a screen reader where available; ensure focus
      is visible and no action requires hover.

## Results record

| Device | OS / browser | Pass/fail | Notes | Screenshot |
|---|---|---|---|---|
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |

Record failures with the exact route, viewport/orientation, and steps to
reproduce. Redact names, email addresses, account numbers, and document content
before sharing screenshots.
