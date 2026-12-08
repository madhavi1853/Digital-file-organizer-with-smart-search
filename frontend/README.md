# Smart File frontend

This Next.js application provides the Smart File workspace. Run `npm ci`, copy `.env.example` to `.env.local`, and run `npm run dev`. The Express API runs separately on port 4000 by default. If the API runs elsewhere, set `API_ORIGIN` to its origin and keep `NEXT_PUBLIC_API_URL=/api/v1` for same-origin API requests.

See the [project README](../README.md) for backend setup, verification, and deployment.

## Deploy on Vercel

Import the repository as a Next.js project with `frontend` as its root directory. Keep Vercel's default install and build commands (`npm ci` and `npm run build`). In the Vercel project settings, add these environment variables for Production:

```text
API_ORIGIN=https://<your-render-service>.onrender.com
NEXT_PUBLIC_API_URL=/api/v1
```

Deploy, then set the backend's `CLIENT_URL` to the exact Vercel origin (for example, `https://your-app.vercel.app`) and redeploy the backend. `API_ORIGIN` is required for production builds so a missing setting cannot silently route requests to localhost.

The backend currently allows one exact `CLIENT_URL`. Vercel Preview deployments use different origins, so API requests from previews will be rejected unless the backend is changed to allow those origins too. Verify the Production deployment unless you have configured preview-origin support.
