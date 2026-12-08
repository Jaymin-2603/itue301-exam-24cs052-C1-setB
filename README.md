# MediSlot Clinic Appointment Booking

## Run the frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` in `frontend/.env` to the Express API base URL. The example uses `http://localhost:5000`; when the value is empty, the Vite development proxy forwards `/api` requests to port 5000.

Run frontend checks from `frontend/` with `npm test`, `npm run lint`, and `npm run build`.

## Task 2 lazy-loading measurement

Both production builds used the same Task 2 source; the eager baseline imported `DoctorPanel` directly, and the lazy build loaded it with `React.lazy` and `Suspense`. Sizes below are the emitted Vite build sizes.

| Build | Main JavaScript bundle | DoctorPanel chunk |
| --- | ---: | ---: |
| Before lazy loading (eager import) | 279.36 kB (87.58 kB gzip) | Included in main bundle |
| After lazy loading (`React.lazy` + `Suspense`) | 280.36 kB (88.16 kB gzip) | 0.86 kB (0.43 kB gzip) |

`DoctorPanel` is a small placeholder in this task, so the lazy-loader adds about 1 kB to the main bundle while deferring the 0.86 kB panel chunk until `/doctor` is opened. The comparison measures the requested chunk behavior; it does not show a net reduction in total JavaScript for this small panel.

### Build and Network evidence

![Vite build output showing the separate DoctorPanel chunk](evidence/doctor-panel-build.png)

![Chrome DevTools network request records captured with Slow 3G emulation, showing DoctorPanel requested on the doctor route](evidence/doctor-panel-network-slow3g.png)

## Tasks 3 and 4: Express API and MongoDB

The backend uses Express, Mongoose, bcryptjs password hashes, and one-hour JWTs. Copy `backend/.env.example` to `backend/.env`, set `MONGO_URI` and a private `JWT_SECRET`, then run:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run seed
npm start
```

The seed script adds three doctors, including one unavailable doctor, and is safe to rerun. Register accounts through `/api/v1/auth/register`; that endpoint always creates a patient. To grant a registered account doctor access, update its role directly in MongoDB, for example: `db.users.updateOne({ email: "doctor@example.com" }, { $set: { role: "doctor" } })`.

Run the backend HTTP and schema checks with `cd backend; npm test`. Run the live MongoDB/API smoke check from `backend/` with `npm run test:live`; it creates uniquely named temporary accounts and appointments, then removes them. Errors are mapped to structured JSON: Mongoose validation failures return **400** with an `errors` list, duplicate keys such as an existing email return **409**, and invalid ObjectIds return **400**.

**Richardson Maturity Model: Level 2.** The API models resources with HTTP verbs, status codes, and JSON representations.

It does not reach Level 3 because responses do not include hypermedia links that guide clients to related actions.
