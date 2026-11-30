<?php

namespace App\Enums;

enum SyncStatus: string
{
    case Accepted = 'accepted';
    case AlreadyProcessed = 'already_processed';
    case Conflict = 'conflict';
    case Rejected = 'rejected';
}
