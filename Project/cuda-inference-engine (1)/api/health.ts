interface VercelReq {
  method?: string;
}

interface VercelRes {
  status: (code: number) => { json: (data: unknown) => void };
}

export default function handler(req: VercelReq, res: VercelRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.status(200).json({
    status: 'ok',
    liveVisionBackendConfigured: Boolean(process.env.GEMINI_API_KEY),
    runtime: 'Vercel Serverless Vision Inference API',
    timestamp: new Date().toISOString(),
  });
}
