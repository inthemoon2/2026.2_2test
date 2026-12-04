/**
 * [1단계 · 가장 먼저 실행] 이해도 점검 시트 백업 (원본은 읽기만 하고 절대 수정하지 않아요)
 *
 * 사용법: 기존 '내 역할 이해도 점검' 구글 시트 > 확장 프로그램 > Apps Script 에
 *        이 파일 내용을 새 파일로 붙여넣고, 함수 backupUnderstanding 을 선택해 [실행].
 * 결과: 같은 드라이브 폴더에 '백업_이해도점검_날짜시간' 시트가 복사되고,
 *       모든 탭의 내용이 담긴 CSV 파일도 함께 저장돼요. (로그에 주소 표시)
 */
function backupUnderstanding() {
  var src = SpreadsheetApp.getActiveSpreadsheet();
  var stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmmss');
  var copy = src.copy('백업_이해도점검_' + stamp);          // 시트 통째 복사(원본 그대로)
  var out = [];
  src.getSheets().forEach(function (sh) {                   // 읽기 전용으로 CSV도 한 부 더
    var v = sh.getDataRange().getDisplayValues();
    var csv = v.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    out.push(DriveApp.createFile('백업_' + stamp + '_' + sh.getName() + '.csv', '\uFEFF' + csv, MimeType.CSV).getUrl());
  });
  Logger.log('백업 시트: ' + copy.getUrl());
  Logger.log('CSV: \n' + out.join('\n'));
  SpreadsheetApp.getUi().alert('백업 완료!\n\n시트 복사본: ' + copy.getName() + '\n(내 드라이브에서 확인)\nCSV ' + out.length + '개도 저장했어요.\n\n이 백업이 있는 걸 확인한 뒤에 통합 작업을 진행하세요.');
  return { id: copy.getId(), url: copy.getUrl() };
}
