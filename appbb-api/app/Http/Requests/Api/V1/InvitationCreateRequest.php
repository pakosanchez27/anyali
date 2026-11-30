<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Family;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class InvitationCreateRequest extends FormRequest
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
            'email' => ['required', 'email', 'max:255'],
            'role' => ['required', Rule::in(['admin', 'caregiver'])],
            'childIds' => ['sometimes', 'array'],
            'childIds.*' => ['uuid'],
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $family = $this->route('family');

                if (! $family instanceof Family) {
                    return;
                }

                $email = strtolower((string) $this->input('email'));

                if ($family->members()->whereRaw('LOWER(email) = ?', [$email])->exists()) {
                    $validator->errors()->add('email', 'Ese correo ya pertenece a la familia.');

                    return;
                }

                $childIds = $this->input('childIds', []);

                if ($childIds === []) {
                    return;
                }

                $available = $family->children()
                    ->whereIn('public_id', $childIds)
                    ->count();

                if ($available !== count(array_unique($childIds))) {
                    $validator->errors()->add('childIds', 'Alguno de los perfiles no pertenece a la familia.');
                }
            },
        ];
    }
}
