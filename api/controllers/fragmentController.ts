import { Router, type Request, type Response } from 'express';
import { fragmentService } from '../services/fragmentService.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  try {
    const fragments = fragmentService.getAllFragments();
    res.json({
      success: true,
      data: fragments,
      count: fragments.length,
      totalTriangles: fragmentService.getTotalTriangleCount(),
    });
  } catch (error) {
    console.error('[FragmentController] 获取碎片列表失败:', error);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.get('/stats', (_req: Request, res: Response) => {
  try {
    res.json({
      success: true,
      data: {
        count: fragmentService.getFragmentsCount(),
        totalTriangles: fragmentService.getTotalTriangleCount(),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const fragment = fragmentService.getFragmentById(id);
    if (!fragment) {
      res.status(404).json({ success: false, message: `未找到 ID 为 ${id} 的碎片` });
      return;
    }
    res.json({ success: true, data: fragment });
  } catch (error) {
    console.error('[FragmentController] 获取碎片详情失败:', error);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

export const fragmentRouter = router;
