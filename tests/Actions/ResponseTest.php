<?php

namespace Encore\Admin\Tests\Actions;

use Encore\Admin\Actions\Response;
use Illuminate\Container\Container;
use Illuminate\Contracts\Routing\ResponseFactory;
use Illuminate\Http\JsonResponse;
use PHPUnit\Framework\TestCase;

class ResponseTest extends TestCase
{
    public function test_success_clears_a_previous_error_status(): void
    {
        $response = (new Response())->toastr()->error('Failed');
        $this->assertFalse($response->status);

        $response->success('Saved')->refresh();

        $this->assertTrue($response->status);
        $this->assertSame('success', $response->getPlugin()->getOptions()['toastr']['type']);
    }

    public function test_error_after_success_still_marks_the_response_as_failed(): void
    {
        $response = (new Response())->toastr()->success('Saved')->error('Failed');

        $this->assertFalse($response->status);
        $this->assertSame('error', $response->getPlugin()->getOptions()['toastr']['type']);
    }

    public function test_a_swal_without_content_does_not_leak_an_empty_dialog(): void
    {
        $response = (new Response())->swal();

        $this->assertSame([], $response->getPlugin()->getOptions());
    }

    public function test_a_swal_message_is_kept(): void
    {
        $response = (new Response())->swal()->error('报告尚未完成，无法生成PDF报告');

        $this->assertSame(
            ['swal' => ['type' => 'error', 'title' => '报告尚未完成，无法生成PDF报告']],
            $response->getPlugin()->getOptions()
        );
    }

    public function test_a_dialog_response_can_be_built_without_a_notification(): void
    {
        $response = (new Response())->refresh();

        $this->assertNull($response->getPlugin());
        $this->assertArrayNotHasKey('swal', $response->getPlugin()?->getOptions() ?? []);
    }

    public function test_a_bare_response_can_still_report_a_message(): void
    {
        $response = (new Response())->success('Saved');

        $this->assertTrue($response->status);
        $this->assertSame('success', $response->getPlugin()->getOptions()['toastr']['type']);
    }

    public function test_positioning_a_bare_response_does_not_fail(): void
    {
        $response = (new Response())->topCenter()->warning('Careful');

        $this->assertSame('warning', $response->getPlugin()->getOptions()['toastr']['type']);
        $this->assertSame('toast-top-center', $response->getPlugin()->getOptions()['toastr']['options']['positionClass']);
    }

    public function test_a_structured_dialog_is_optional(): void
    {
        $response = (new Response())->success('Saved')->refresh();

        $this->assertArrayNotHasKey('dialog', $this->serializeResponse($response));
        $this->assertArrayNotHasKey('dialog', $this->serializeResponse($response->dialog([])));
    }

    public function test_a_structured_dialog_preserves_data_status_and_existing_notifications(): void
    {
        $dialog = [
            'title' => 'Import results',
            'type' => 'warning',
            'data' => [
                'summary' => [['key' => 'imported', 'label' => 'Imported', 'value' => 0]],
                'table' => [
                    'columns' => [['key' => 'valid', 'label' => 'Valid'], ['key' => 'reason', 'label' => 'Reason']],
                    'rows' => [['valid' => false, 'reason' => null]],
                    'totalRows' => 2,
                ],
            ],
        ];
        $response = (new Response())->swal()->error('Import failed');
        $this->assertSame($response, $response->dialog($dialog + ['html' => 'unsupported']));
        $serialized = $this->serializeResponse($response->refresh());

        $this->assertSame($dialog, $serialized['dialog']);
        $this->assertFalse($serialized['status']);
        $this->assertSame(['type' => 'error', 'title' => 'Import failed'], $serialized['swal']);
        $this->assertSame(['action' => 'refresh', 'value' => true], $serialized['then']);
    }

    private function serializeResponse(Response $response): array
    {
        $previous = Container::getInstance();
        $container = new Container();
        $factory = $this->createStub(ResponseFactory::class);
        $factory->method('json')->willReturnCallback(static fn (array $data) => new JsonResponse($data));
        $container->instance(ResponseFactory::class, $factory);
        Container::setInstance($container);

        try {
            return $response->send()->getData(true);
        } finally {
            Container::setInstance($previous);
        }
    }
}
