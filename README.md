# Venera 中文漫画书源（自制）

给 [Venera](https://github.com/venera-app/venera) 用的 JS 漫画书源，从站点公开页面/公开接口取内容，不绕过登录、付费或验证。

## 下载

到 [Releases](../../releases) 页，直接下载单个 `.js` 文件即可（没有打包压缩）。

## 书源清单

| 文件 | 书源 | 站点 | 发现 | 搜索 | 章节图片 |
| --- | --- | --- | --- | --- | --- |
| `dm5.js` | 动漫屋 | m.dm5.com | ✔ | ✔ | P.A.C.K.E.R 纯数据解包 |
| `mangabz.js` | Mangabz | www.mangabz.com | ✔ | ✔ | `chapterimage.ashx` 接口 + 解包 |
| `dongman.js` | 咚漫漫画 | www.dongmanmanhua.cn | ✔ | ✔ | viewer 页 `data-url` |
| `mangayun.js` | 云漫 | mangayun.com | ✔ | ✔ | 签名接口 `/api/chapter-images` |
| `rumanhua.js` | 如漫画 | m.rumanhua2.com | ✔ | ✔ | 页面脚本解包 + XOR |

## 导入方式

Venera → 漫画源 → 从文件添加 → 选 `.js`。

## 说明

- 只读站点公开内容；需要登录/付费的章节会明确报错，请到原站阅读。
- 站点改版后选择器会失效，属正常情况，可到 Issue 反馈。
- 云漫的签名盐值内嵌在前端，站点更新后可能失效。
- 封面：咚漫取原图、Mangabz 取 360x480；动漫屋站点只提供 180x240 缩略图，已是站上最大规格。

## 许可

[MITNC-1.0](LICENSE)（MIT + NO CLAUDE License，SPDX: `LicenseRef-MITNC-1.0`）：除排除方外，授权与 MIT 相同；Anthropic 及其关联方、Claude 系列产品与爬虫不在授权范围内。这是 source-available 许可，不是 OSI 意义上的开源许可。

书源代码自行维护，与各站点无隶属关系；内容版权归原权利人所有。