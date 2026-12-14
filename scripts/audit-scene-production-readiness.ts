import { runSceneProductionReadinessAudit } from '@/config/sceneProductionReadiness';

const report = runSceneProductionReadinessAudit();

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} else {
  console.log('VOLODКA — SCENE PRODUCTION READINESS');
  console.log('Сцен: ' + report.sceneCount);
  console.log(
    'Статус: ' + report.overallStatus +
    ' | блокеры: ' + report.staticBlockerCount +
    ' | на проверку: ' + report.reviewCount +
    ' | runtime не подтверждён: ' + report.unverifiedCount,
  );
  console.log('Production Ready: NO — runtime acceptance не зарегистрирован.');

  if (report.globalFindings.length > 0) {
    console.log('\nGLOBAL');
    for (const finding of report.globalFindings) {
      console.log('  [' + finding.severity.toUpperCase() + '] ' + finding.message);
    }
  }

  for (const scene of report.scenes) {
    const summary = Object.entries(scene.domains)
      .filter(([, result]) => result.status !== 'pass')
      .map(([domain, result]) => domain + ':' + result.status)
      .join(' ');
    console.log(
      '\n[' + scene.overallStatus.toUpperCase() + '] ' + scene.sceneId +
      ' — ' + scene.name +
      ' | floor ' + scene.metrics.floors +
      ', walls ' + scene.metrics.walls +
      ', obstacles ' + scene.metrics.obstacles +
      ', exits ' + scene.metrics.exits +
      ', props ' + (scene.metrics.staticProps + scene.metrics.triggerZoneProps) +
      ', authored models ' + scene.metrics.authoredModelUrls,
      ', NPC ' + scene.metrics.scheduledNpcIds.length,
    );
    if (summary) console.log('  ' + summary);
    for (const domain of Object.values(scene.domains)) {
      for (const finding of domain.findings) {
        if (finding.severity === 'unverified') continue;
        console.log(
          '  [' + finding.severity.toUpperCase() + '] ' +
          finding.domain + '/' + finding.code + ': ' + finding.message,
        );
      }
    }
  }
}

if (report.staticBlockerCount > 0) process.exitCode = 1;
