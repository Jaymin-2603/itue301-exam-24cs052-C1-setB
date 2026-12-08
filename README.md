# MediSlot Clinic Appointment Booking

## Run the frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` in `frontend/.env` to the Express API base URL. The example uses `http://localhost:5000`; when the value is empty, the Vite development proxy forwards `/api` requests to port 5000.

Patients can create an account at `/signup`; registration always assigns the patient role.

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

To add a linked demo patient, doctor login/profile, and booked appointment, run `npm run seed:demo` from `backend/`. It is idempotent and prints generated passwords only when it creates the accounts.

The server prints a clear connection state without exposing the URI or credentials:

```text
[MongoDB] connected: medislot
[MongoDB] not connected: <reason>
```

Run the backend HTTP and schema checks with `cd backend; npm test`. Run the live MongoDB/API smoke check from `backend/` with `npm run test:live`; it creates uniquely named temporary accounts and appointments, then removes them. Errors are mapped to structured JSON: Mongoose validation failures return **400** with an `errors` list, duplicate keys such as an existing email return **409**, and invalid ObjectIds return **400**.

**Richardson Maturity Model: Level 2.** The API models resources with HTTP verbs, status codes, and JSON representations.

It does not reach Level 3 because responses do not include hypermedia links that guide clients to related actions.

## Task 5: Cache, reminders, and scaling

### Postman doctor-list timings

Recorded with the Postman CLI collection at `backend/postman/MediSlot-Cache-Timing.postman_collection.json` against the local MongoDB-backed API. With `npm start` running, `npm run evidence:cache` repeats the run; it creates a temporary doctor account, toggles availability to invalidate the cache between pairs, then deletes the account and restores availability.

| `GET /api/v1/doctors` result | Sample 1 | Sample 2 | Sample 3 | Average |
| --- | ---: | ---: | ---: | ---: |
| MISS (`X-Cache: MISS`) | 6 ms | 4 ms | 5 ms | **5 ms** |
| HIT (`X-Cache: HIT`) | 4 ms | 4 ms | 2 ms | **3.33 ms** |

In this run, cache hits averaged 1.67 ms faster because they skipped the MongoDB query and returned the cached doctor list.

### Nonblocking reminder evidence

The reminder listener delays 2 seconds; the captured terminal output shows the booking response logged before the reminder finishes:

```text
[REMINDER] start 2026-12-08T09:57:02.813Z appointment=MS17967238228114388
[POST] [/api/v1/appointments] [201] [5.96 ms]
[REMINDER] done 2026-12-08T09:57:04.819Z appointment=MS17967238228114388
```

### Three-instance scaling analysis

- `node-cache` is separate in each process, so instances can return stale doctor data; replace it with Redis and shared invalidation/pub-sub.
- An in-process `EventEmitter` notifies only the instance that handled the booking; publish reminders to a durable shared queue with idempotent workers.
- Two instances can both pass the slot-clash query before either saves; reserve each `(doctorId, date, timeSlot)` in a unique MongoDB slot record and release it on cancellation.
- Keep API instances stateless: put shared cache, booking coordination, and background work in Redis/MongoDB/a durable queue rather than process memory.
