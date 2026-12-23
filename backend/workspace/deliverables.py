"""Suggested upload slots for production schedules without explicit deliverables."""

OUTPUTS = {
    "创意方案制作": "创意方案初稿",
    "提交创意方案": "创意方案提报版",
    "沟通修改创意方案": "创意方案修订稿",
    "确认创意方案": "创意方案确认记录",
    "寻找场地": "候选场地清单及勘景资料",
    "场地提报": "场地提报方案",
    "第一次fitting": "首次试装照片及反馈",
    "制作ppm": "PPM 提案初稿",
    "firstppm会议": "首次 PPM 会议纪要",
    "修改ppm": "PPM 修订稿",
    "finalppm会议": "最终 PPM 确认记录",
    "筹备": "拍摄通告单",
    "fitting日": "定装照",
    "拍摄日": "拍摄素材交接清单",
    "acopy制作": "ACOPY 粗剪初版",
    "acopy提交": "ACOPY 送审版",
    "acopy修改": "ACOPY 修订版",
    "acopy确认定剪": "定剪确认记录",
    "bcopy制作": "BCOPY 精剪初版",
    "bcopy提交": "BCOPY 送审版",
    "bcopy修改": "BCOPY 修订版",
    "bcopy确认": "BCOPY 确认记录",
    "finalcopy制作": "成片校对版",
    "finalcopy提交大档": "最终成片交付文件",
    "整理平面小档": "平面选片预览稿",
    "平面小档提交": "平面选片送审稿",
    "确认选图": "选片确认清单",
    "修图第一版提交": "第一版精修图",
    "修图第一版反馈及修改": "第一版精修修改稿",
    "修图第二版": "第二版精修图",
    "修图第二版反馈": "第二版修图反馈记录",
    "修图确认": "精修定稿确认记录",
    "输出大档": "高清图片输出清单",
    "提交大档": "高清图片交付文件",
}


def suggested_deliverables(name):
    key = "".join(name.lower().split())
    if key in OUTPUTS:
        return [OUTPUTS[key]]
    suffix = "记录" if any(word in key for word in ("审核", "确认", "会议", "验收", "反馈")) else "成果文件"
    return [name[:190] + suffix]
