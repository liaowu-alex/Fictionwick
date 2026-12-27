export const unknownResult = 'We couldn’t confirm the result. Check the original request and any charges. Don’t submit it again.'
const signIn = 'Sign in again to continue.'
const storyChanged = 'The story or model changed. Review it before sending.'

// ApiError.message may come directly from the service. Display only known
// wording, even for English responses. Keep receipt/retry logic in requests.ts.
const byCode = new Map([
  ['OFFLINE_PREVIEW', 'Open the web studio to use online features.'],
  ['UNAUTHORIZED', signIn],
  ['FORBIDDEN', 'You don’t have permission for this action. Check your account and access.'],
  ['NOT_FOUND', 'We couldn’t find the requested item.'],
  ['CONFLICT', 'This record changed. Review the latest version before continuing.'],
  ['LIMIT', 'The request limit has been reached. Check your usage and recent activity.'],
  ['VALIDATION_ERROR', 'Check the details you entered.'],
  ['INVALID_OUTPUT', 'The response was invalid. Check the original task and its costs.'],
  ['INVALID_REVIEW', 'The review could not be verified. Check the original task.'],
  ['AUTH_INVALID', 'Check your sign-in details or verification code.'],
  ['AUTH_CANCELLED', 'Sign-in cancelled. You can choose another method.'],
  ['ACCOUNT_CONFLICT', 'Sign in to your original account first, then link it in Account & security.'],
  ['PREVIEW_REQUIRED', 'Reopen the preview on an approved device.'],
  ['FLOW_EXPIRED', 'Verification expired. Start again on this page in the original browser.'],
  ['REGISTRATION_CLOSED', 'Registration is closed. Return to sign-in.'],
  ['GOOGLE_DISABLED', 'This sign-in method is unavailable. Choose another one.'],
  ['NOT_SENT', 'Request not sent. Update your browser or use a password if available.'],
  ['MAIL_UNKNOWN', 'We can’t confirm the code request. Check your inbox first.'],
  ['MAIL_UNAVAILABLE', 'We can’t send a code right now.'],
  ['RESULT_UNKNOWN', unknownResult],
  ['TIMEOUT', 'The request timed out. ' + unknownResult],
  ['UNAVAILABLE', 'The service is unavailable. ' + unknownResult],
  ['INTERNAL_ERROR', unknownResult],
])

// Several local checks share the same API code. Match the code as well as the
// wording so an unexpected response cannot override an authorization failure.
const byDetail = new Map([
  ['FORBIDDEN:隔离工作台只允许本机演示。', 'This workspace runs local demos only.'],
  ['FORBIDDEN:受托许可已失效，请重新核对。', 'The delegation is no longer valid. Review the authorization.'],
  ['NOT_FOUND:本服务未开放真实委托。', 'Live commissions are unavailable on this service.'],
  ['NOT_FOUND:找不到这部作品，请刷新书架。', 'Story not found. Refresh your library.'],
  ['CONFLICT:该作品已存在，请核对后重新导入。', 'This story already exists. Check your library before importing.'],
  ['CONFLICT:存档已变化。', 'The archive changed. Check the latest version.'],
  ['CONFLICT:私稿或本次交接有变化，请重新核对。', 'The private draft or handoff changed. Review both before continuing.'],
  ['CONFLICT:真实委托授权已变更，请重新核对。', 'The live commission authorization changed. Review its scope and cost.'],
  ['CONFLICT:本作或模型已变化，请重新核对。', storyChanged],
  ['CONFLICT:' + storyChanged, storyChanged],
  ['UNAVAILABLE:存档回执无法核对。', 'We couldn’t verify the save receipt. Check the archive before making more changes.'],
  ['UNAVAILABLE:请更新工作台服务后再整理作品。', 'Update the studio service before organizing your stories.'],
  ['UNAVAILABLE:暂时无法连接本机服务，请检查服务后重试。', 'Check the local service. ' + unknownResult],
])

export function apiErrorText(code: string, message: string) {
  const fallback = byCode.get(code)
  if (!fallback) return unknownResult
  return byDetail.get(code + ':' + message) ?? fallback
}

// These are local validation errors, never manuscript text or service replies.
const local = new Map([
  ['请使用相对路径 /api', 'Use the relative path /api.'],
  ['请重新验证身份。', signIn],
  ['请重新登录。', signIn],
  ['当前入口不支持访客创作。', 'Guest writing is unavailable in this workspace.'],
  ['请重新核对登录状态和选段。', 'Check your sign-in and the selected passage.'],
  ['工作区版本不符或尚未就绪，请稍后重试。', 'The workspace version doesn’t match or the workspace isn’t ready.'],
  ['本机服务还没有就绪，请稍后重试。', 'The local service isn’t ready yet.'],
  ['无法访问当前工作区。', 'This workspace is unavailable.'],
  ['无法读取本人的工作区。', 'We couldn’t load your workspace.'],
  ['返回的项目与当前项目不符，请重新读取。', 'The response was for a different project. Reopen this project.'],
  ['稿件版本与请求不符，请重新读取。', 'The manuscript version doesn’t match your request. Check the saved draft.'],
  ['存档范围或版本不符，请重新读取。', 'The archive scope or version doesn’t match. Check the latest archive.'],
  ['存档在读取期间有更新，请重新读取。', 'The archive changed while loading. Check the latest version.'],
  ['DRAFT_UNAVAILABLE', 'Draft storage is unavailable. Copy any unsaved text before leaving this page.'],
  ['VAULT_UNAVAILABLE', 'Secure storage is unavailable. Keep a copy of any unsaved notes.'],
  ['MARKS_UNVERIFIED', 'We couldn’t verify the marked passages. Check them against your draft.'],
  ['笔记格式有误', 'The notes are in an invalid format.'],
  ['未同步', 'Changes have not synced.'],
  ['上次创建作品还未确认，请先在我的作品里核对，或恢复原目标字数后重试。', 'Creation was not confirmed. Check My stories and the original target length.'],
  ['稿件有更新，请核对后再导出。', 'The draft changed. Check it again before exporting.'],
  ['新稿已变化，请从最近项目打开后对照未保存文字。', 'The draft changed. Compare your unsaved text with the copy in Recent stories.'],
  ['批注尚未同步，请先核对后再写入正文。', 'Annotations have not synced. Review them before applying edits.'],
  ['采纳后的版本有变化，请核对正文与版本记录。', 'The version changed after acceptance. Check your draft and version history.'],
  ['写入后版本有变化，请重新核对正文和版本记录。', 'The version changed after saving. Check your draft and version history.'],
  ['请重新读取本作资料。', 'Reload the sources for this story.'],
  ['批次有变化，请重新读取。', 'The batch changed. Reload its details.'],
  ['请重新打开记录。', 'Reopen the record.'],

  ['真实委托信息不完整，请重新查询。', 'Live commission details are incomplete. Check the commission status.'],
  ['真实委托仅限无历史的新作，请核对原话和发送范围。', 'Live commissions require a new story with no history. Review the original text and what will be shared.'],
  ['未确认真实委托是否送达，请重查原任务。没有重新提交。', 'Delivery of the live commission is unconfirmed. Check the original task. Nothing was resubmitted.'],
  ['上次发送尚待核对，请先查询原任务。', 'Delivery is unconfirmed. Check the original task before sending anything else.'],
  ['本作已有运行中的任务，请先查看进度。', 'A task is already running for this story. Check its progress first.'],
  ['创作依据已变化，请重新核对本次授权。', 'The story inputs changed. Review your authorization before continuing.'],
  ['原请求已变化，请核对任务记录。', 'The original request changed. Check task history.'],
  ['无法核实本次任务的原确认单。', 'We couldn’t verify the original approval for this task.'],
  ['请重新核对原任务和确认单。', 'Review the original task and its approval.'],
  ['回执与原任务不符，请重查进度。', 'The receipt doesn’t match the original task. Check its progress.'],
  ['还未查到修订回执，请稍后重查原任务。没有重新发送。', 'No revision receipt yet. Check the original task later. Nothing was resent.'],
  ['委托依据或费用有变化，未继续执行。', 'The commission details or cost changed. The task did not resume.'],
  ['任务与当前项目不符。', 'The task belongs to a different project.'],
  ['进度与当前任务不符，请重新读取。', 'The progress report doesn’t match this task. Check the original task.'],
  ['请重新读取批量任务。', 'Reload the batch task.'],
  ['本次委托的逐笔费用与进度不符，请重查原任务。', 'The itemized charges don’t match the reported progress. Check the original task.'],
  ['委托进度或费用已变，请重查原任务。', 'Progress or costs changed. Check the original task.'],
  ['缺少本次补章底稿，请检查任务记录。', 'The draft for the missing chapters is unavailable. Check task history.'],
  ['原授权清单与受理底稿不符，请核对后重新委托。', 'The approved chapter list doesn’t match the draft on file. Review both before authorizing any work.'],
  ['继续前须重新确认外发范围和费用。', 'Before resuming, confirm what will be sent externally and how much it will cost.'],
  ['本次修订需要重新核对原任务、版本与费用。', 'Review the original task, version and cost before revising.'],
  ['请核对原任务，重新同意这处修改后再继续。', 'Review the original task and approve this change again before continuing.'],
  ['回执与当前任务不符，请检查任务记录。', 'The receipt doesn’t match this task. Check task history.'],
  ['本版正文与原任务的章节不符。', 'The chapters in this version don’t match the original task.'],
  ['本次修订的身份或版本不符。', 'The account or version doesn’t match this revision.'],
  ['身份、版本或费用已变化，请重新核对。', 'The account, version or cost changed. Review all three before continuing.'],

  ['未能确认本次改写是否受理，请先核对任务记录。', 'We couldn’t confirm whether the rewrite was accepted. Check task history first.'],
  ['任务与本次选段要求不符，请核对任务记录。', 'The task doesn’t match your passage instructions. Check task history.'],
  ['底稿已变化，请重新核对。', 'The draft changed. Check the latest text.'],
  ['底稿已变化，请核对后再发送。', 'The draft changed. Review it before sending.'],
  ['请检查待改清单。', 'Check the list of pending edits.'],
  ['请核对原文、修改意见和选段范围后再一起发送。', 'Review the original text, instructions and selection ranges before sending them together.'],
  ['底稿已变化，已停止发送，请重新核对。', 'Sending stopped because the draft changed. Review the latest text and task history.'],
  ['本次改写已暂停发送，请核对任务记录。', 'Sending rewrite requests is paused. Check task history.'],
  ['请核对候选正文和选段范围后再发送。', 'Check the proposal text and selection range before sending.'],
  ['总监回复与本次选段不符，请重新核对。', 'The director’s reply doesn’t match the selection. Review the original request.'],
  ['候选与所选版本不符，请重查原任务。', 'The proposal doesn’t match the selected version. Check the original task.'],

  ['请检查草稿中的附件。', 'Check the attachments in your draft.'],
  ['每条消息最多附 4 个文件。请移除一些后重试。', 'Attach up to four files per message. Remove some and try again.'],
  ['支持 PNG、JPG、GIF、WebP、PDF 和 UTF-8 的 TXT、MD。', 'Choose PNG, JPG, GIF, WebP, PDF or UTF-8 TXT and MD files.'],
  ['请选择非空文件，每个文件不超过 5 MB。', 'Choose nonempty files up to 5 MB each.'],
  ['请检查文件名，去掉路径或特殊符号，最多 160 个字符。', 'Use a file name up to 160 characters without paths or special characters.'],
  ['图片未发送。无法预览，请重新选择有效的图片。', 'Image not sent. Preview failed. Choose a valid image.'],
  ['无法读取，请使用 UTF-8 编码的文本。', 'Could not read the file. Use UTF-8 text.'],
  ['没有读到可用的文字。', 'No readable text found.'],
  ['无法读取 PDF，请重新选择。', 'Could not read the PDF. Select it again.'],
  ['无法核对附件。', 'We couldn’t verify the attachment.'],
  ['暂无已保存正文。', 'There is no saved text yet.'],
  ['下载已取消。', 'Download cancelled.'],
  ['请在当前页面重试。', 'Start the download from this page.'],
  ['编码后超过 24 MiB，请选用较小的文件。', 'The encoded file exceeds 24 MiB. Choose a smaller file.'],
  ['仅支持 TXT 和 Markdown（.md）文件。', 'Choose a TXT or Markdown (.md) file.'],
  ['文件超过 24 MiB，请选择较小的文件。', 'The file exceeds 24 MiB. Choose a smaller file.'],
  ['无法读取，请确认文件是 UTF-8 编码。', 'Could not read the file. Check that it uses UTF-8.'],
  ['资料为空或含无效字符，请重新选择。', 'The source is empty or contains invalid characters. Choose another file.'],
  ['文件无法读取，请重新选择。', 'Could not read the file. Choose another file.'],
])

export function localErrorText(message: string) {
  return local.get(message) ?? (message.trim() && !/\p{Script=Han}/u.test(message) ? message : unknownResult)
}
