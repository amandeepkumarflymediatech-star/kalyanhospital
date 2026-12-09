function kalyanInitKneeAssessment() {
    const form = document.getElementById('kneeAssessmentForm');
    const generateButton = document.getElementById('kneeGenerateProfile');
    const range = document.getElementById('pain-level');
    const rangeOutput = document.getElementById('pain-level-value');
    const result = document.getElementById('kneeAssessmentResult');
    const resultTitle = document.getElementById('knee-result-title');
    const resultSummary = document.getElementById('knee-result-summary');
    const resultGuidance = document.getElementById('knee-result-guidance');
    const resetButton = document.getElementById('kneeAssessmentReset');

    if (!form || !generateButton || !range || !result) return;

    function updatePainValue() {
        rangeOutput.textContent = range.value + ' / 10';
    }

    range.addEventListener('input', updatePainValue);

    function generateProfile() {
        if (!form.reportValidity()) return;

        const data = new FormData(form);
        const painReported = data.get('kneePain') === 'yes';
        const painRating = painReported ? Number(data.get('painLevel')) : 0;
        const indicators = [
            data.get('stairs') === 'no',
            data.get('squat') === 'no',
            data.get('stiffness') === 'yes',
            data.get('clicking') === 'yes',
            data.get('swelling') === 'yes'
        ];
        const reportedIndicators = indicators.filter(Boolean).length;
        const impact = painRating + reportedIndicators;
        const patientName = String(data.get('fullName') || '').trim();
        const firstName = patientName.split(/\s+/)[0];

        let title;
        let guidance;
        if (impact >= 10) {
            title = 'Several symptoms to discuss';
            guidance = 'Your answers include a higher pain rating or several reported indicators. Consider arranging an assessment with an orthopaedic professional.';
        } else if (impact >= 4) {
            title = 'Some symptoms reported';
            guidance = 'Your answers include symptoms that may be worth discussing at an appointment, especially if they persist or affect everyday movement.';
        } else {
            title = 'Fewer symptoms reported';
            guidance = 'Your answers indicate fewer reported symptoms today. If discomfort appears, worsens, or limits daily activity, seek advice from a healthcare professional.';
        }

        resultTitle.textContent = (firstName ? firstName + ', ' : '') + title;
        const painText = painReported
            ? 'Knee pain reported at ' + painRating + ' out of 10.'
            : 'No knee pain reported.';
        resultSummary.textContent = painText + ' ' + reportedIndicators + ' of 5 clinical indicators were reported.';
        resultGuidance.textContent = guidance;
        result.hidden = false;
        result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    generateButton.addEventListener('click', generateProfile);
    form.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && event.target.tagName !== 'SELECT') {
            event.preventDefault();
            generateProfile();
        }
    });

    resetButton.addEventListener('click', function () {
        form.reset();
        updatePainValue();
        result.hidden = true;
        form.querySelector('input')?.focus();
    });

    updatePainValue();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', kalyanInitKneeAssessment);
} else {
    kalyanInitKneeAssessment();
}
