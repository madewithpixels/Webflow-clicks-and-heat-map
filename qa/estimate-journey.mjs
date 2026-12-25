export const estimateStages = ['project_type', 'website_size', 'brand_state', 'content_state', 'visual_assets', 'features'];
const answers = ['new-site', 'small', 'established', 'everything', 'pro', 'blog'];

export async function runEstimateJourney(page, input = 'click') {
  const wizard = page.locator('#mwp-adv');
  const active = wizard.locator('[data-stage][data-active="true"]');
  const forward = wizard.locator('[data-track="estimate-next"]:visible').first();
  const back = wizard.locator('[data-track="estimate-back"]:visible').first();
  const activate = async (control, force = false) => {
    if (input === 'keyboard') {
      await control.focus();
      await control.press('Enter');
    } else if (input === 'touch') await control.tap({ force });
    else await control.click({ force });
  };
  const at = stage => wizard.locator(`[data-stage="${stage}"][data-active="true"]`).waitFor();
  await page.waitForFunction(() => document.querySelector('#mwp-adv')?.dataset.mwpMapsInitialised === 'true');
  await at(estimateStages[0]);
  await activate(forward, true);
  await at(estimateStages[0]);
  for (const [index, stage] of estimateStages.entries()) {
    await at(stage);
    await activate(active.locator(`[data-answer-id="${answers[index]}"]`));
    if (index === estimateStages.length - 1) break;
    await activate(forward);
    if (index === 0) {
      await at(estimateStages[1]);
      await activate(back);
      await at(estimateStages[0]);
      await activate(active.locator(`[data-answer-id="${answers[0]}"]`));
      await activate(forward);
    }
  }
  return wizard;
}
