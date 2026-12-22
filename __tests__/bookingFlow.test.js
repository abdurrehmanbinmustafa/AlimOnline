const fs = require('fs');
const path = require('path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// Booking flow order (user-specified):
// service -> fiqh -> location -> date/time -> matching Aalims ->
// select Alim -> review (all details + selected Alim) -> confirm booking.
describe('booking flow order', () => {
  it('home service selection goes to fiqh (step 1)', () => {
    expect(read('src/screens/HomeScreen.js')).toContain(
      "navigation.navigate('Step1_FiqhSelection', {service})",
    );
  });

  it('date/time (step 3) goes to matching Aalims (step 4), not review', () => {
    const step3 = read('src/screens/booking/Step3_DateTime.js');
    expect(step3).toContain("navigation.navigate('Step4_NearbyAalims'");
    expect(step3).not.toContain('Step5_ReviewConfirm');
  });

  it('selecting an Alim (step 4) goes to review/confirm (step 5) with the Alim', () => {
    const step4 = read('src/screens/booking/Step4_NearbyAalims.js');
    expect(step4).toContain('Step 4 of 5');
    expect(step4).toContain("navigation.navigate('Step5_ReviewConfirm'");
    expect(step4).toContain('selectedAlim,');
    // The request is NOT sent from the Aalims list any more.
    expect(step4).not.toContain('createRequest');
    expect(step4).toContain('Review & Confirm');
  });

  it('review (step 5) shows all details plus selected Alim and confirms', () => {
    const step5 = read('src/screens/booking/Step5_ReviewConfirm.js');
    expect(step5).toContain('Step 5 of 5');
    for (const label of ['Service', 'Fiqh', 'Location', 'Date', 'Time']) {
      expect(step5).toContain(`>${label}<`);
    }
    expect(step5).toContain('Selected Alim');
    expect(step5).toContain('selectedAlim?.name');
    expect(step5).toContain('Confirm Booking');
    expect(step5).toContain('requestsApi.createRequest(requestData)');
    expect(step5).toContain('alimId: Number(selectedAlim.alimId)');
  });

  it('navigator registers step 4 Aalims before step 5 review', () => {
    const nav = read('src/navigation/AppNavigator.js');
    expect(nav.indexOf('Step4_NearbyAalims')).toBeGreaterThan(-1);
    expect(nav.indexOf('Step4_NearbyAalims')).toBeLessThan(
      nav.indexOf('Step5_ReviewConfirm'),
    );
  });
});
