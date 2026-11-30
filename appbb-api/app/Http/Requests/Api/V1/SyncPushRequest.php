<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\SyncAction;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SyncPushRequest extends FormRequest
{
    /**
     * Entity types accepted by the synchronization contract.
     *
     * @var array<int, string>
     */
    public const ENTITY_TYPES = [
        'child',
        'breastfeeding_session',
        'bottle_feeding',
        'diaper_change',
        'complementary_feeding',
        'health_entry',
        'medication_treatment',
        'medication_administration',
        'vaccine_record',
        'pediatric_appointment',
        'development_milestone',
        'activity_log',
        'hygiene_record',
        'toilet_attempt',
        'milk_lot',
        'sleep_session',
        'growth_measurement',
    ];

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'operations' => ['required', 'array', 'min:1', 'max:100'],
            'operations.*.operationId' => ['required', 'uuid'],
            'operations.*.familyId' => ['required', 'uuid'],
            'operations.*.entityType' => ['required', Rule::in(self::ENTITY_TYPES)],
            'operations.*.entityId' => ['required', 'uuid'],
            'operations.*.action' => ['required', Rule::in(array_column(SyncAction::cases(), 'value'))],
            'operations.*.occurredAt' => ['required', 'date'],
            'operations.*.payload' => ['present', 'array'],
        ];
    }
}
