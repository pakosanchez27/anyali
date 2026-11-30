<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ChildCreateRequest extends FormRequest
{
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
            'id' => ['required', 'uuid'],
            'name' => ['required', 'string', 'min:1', 'max:120'],
            'birthDate' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'sex' => ['nullable', Rule::in(['female', 'male', 'intersex', 'undisclosed'])],
            'feedingMethods' => ['sometimes', 'array'],
            'feedingMethods.*' => [Rule::in(['breastfeeding', 'formula', 'mixed', 'complementary'])],
            'activeModules' => ['sometimes', 'array'],
            'activeModules.*' => [Rule::in(['breastfeeding', 'bottle', 'diaper', 'sleep', 'growth'])],
            'preferences' => ['sometimes', 'array'],
            'preferences.weightUnit' => ['required_with:preferences', Rule::in(['kg', 'lb'])],
            'preferences.lengthUnit' => ['required_with:preferences', Rule::in(['cm', 'in'])],
            'preferences.timeFormat' => ['required_with:preferences', Rule::in(['h12', 'h24'])],
        ];
    }
}
